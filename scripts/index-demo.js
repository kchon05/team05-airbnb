require('dotenv').config();

const { MongoClient } = require('mongodb');

const sourceDatabaseName = process.env.MONGODB_DB;
const appDatabaseName = process.env.APP_DB || 'info430_apps';
const team = process.env.TEAM;

if (!team || !/^[a-zA-Z0-9_-]+$/.test(team)) {
  throw new Error('Set a valid TEAM in .env before running the search index demo.');
}

const listingsCollectionName = `${team}_listings`;
const searchIndexName = `${team}_search_location_rating`;
const searchSort = { 'review_scores.review_scores_rating': -1 };
const searchLimit = 24;
const searchProjection = {
  name: 1,
  price: 1,
  images: 1,
  address: 1,
  review_scores: 1
};
const searchIndex = {
  searchLocations: 1,
  'review_scores.review_scores_rating': -1
};

function getListingsCollection(client) {
  return client.db(appDatabaseName).collection(listingsCollectionName);
}

async function ensureListingsCopy(client) {
  if (!sourceDatabaseName || !process.env.MONGODB_URI) {
    throw new Error('Set MONGODB_URI and MONGODB_DB in .env before using listing search.');
  }

  const appDb = client.db(appDatabaseName);
  const collectionExists = await appDb.listCollections(
    { name: listingsCollectionName },
    { nameOnly: true }
  ).hasNext();

  if (collectionExists) {
    const preparedListing = await appDb.collection(listingsCollectionName).findOne(
      { searchLocations: { $type: 'array' } },
      { projection: { _id: 1 } }
    );
    if (!preparedListing) {
      throw new Error(
        `${listingsCollectionName} already exists but is not a prepared search copy; it was left unchanged.`
      );
    }
    return appDb.collection(listingsCollectionName);
  }

  const source = client.db(sourceDatabaseName).collection('listingsAndReviews');
  await source.aggregate([
    {
      $project: {
        name: 1,
        price: 1,
        images: { picture_url: 1 },
        address: { market: 1, suburb: 1, government_area: 1 },
        review_scores: { review_scores_rating: 1 }
      }
    },
    {
      $set: {
        searchLocations: {
          $filter: {
            input: [
              { $toLower: { $ifNull: ['$address.market', ''] } },
              { $toLower: { $ifNull: ['$address.suburb', ''] } },
              { $toLower: { $ifNull: ['$address.government_area', ''] } }
            ],
            as: 'location',
            cond: { $ne: ['$$location', ''] }
          }
        }
      }
    },
    { $out: { db: appDatabaseName, coll: listingsCollectionName } }
  ]).toArray();

  return appDb.collection(listingsCollectionName);
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildSearchFilter(search) {
  const normalizedSearch = search.trim().toLocaleLowerCase();
  return { searchLocations: new RegExp(`^${escapeRegex(normalizedSearch)}`) };
}

function findPlanStages(plan, stages = []) {
  if (!plan || typeof plan !== 'object') return stages;
  if (typeof plan.stage === 'string') stages.push(plan.stage);
  for (const value of Object.values(plan)) {
    if (value && typeof value === 'object') findPlanStages(value, stages);
  }
  return stages;
}

function summarizeExplain(explain) {
  const execution = explain.executionStats;
  const stages = findPlanStages(explain.queryPlanner.winningPlan);
  const stage = stages.includes('IXSCAN')
    ? 'IXSCAN'
    : stages.includes('COLLSCAN')
      ? 'COLLSCAN'
      : stages[0];
  const values = {
    stage,
    totalDocsExamined: execution.totalDocsExamined,
    totalKeysExamined: execution.totalKeysExamined,
    nReturned: execution.nReturned,
    executionTimeMillis: execution.executionTimeMillis
  };

  if (Object.values(values).some(value => value === undefined)) {
    throw new Error('MongoDB explain did not return all expected execution statistics.');
  }
  return values;
}

async function explainSearch(collection, search) {
  const explain = await collection.find(buildSearchFilter(search), {
    projection: searchProjection
  }).sort(searchSort).limit(searchLimit).explain('executionStats');
  return summarizeExplain(explain);
}

async function ensureSearchIndex(collection) {
  await collection.createIndex(searchIndex, { name: searchIndexName });
}

async function compareSearchIndex(collection, search) {
  const existingIndexes = await collection.listIndexes().toArray();
  if (existingIndexes.some(index => index.name === searchIndexName)) {
    await collection.dropIndex(searchIndexName);
  }

  let indexCreated = false;
  try {
    const before = await explainSearch(collection, search);
    await ensureSearchIndex(collection);
    indexCreated = true;
    const after = await explainSearch(collection, search);
    return { query: search, before, after };
  } finally {
    if (!indexCreated) await ensureSearchIndex(collection);
  }
}

function printComparison(result) {
  console.table([
    { Measure: 'Winning plan stage', Before: result.before.stage, After: result.after.stage },
    { Measure: 'Documents examined', Before: result.before.totalDocsExamined, After: result.after.totalDocsExamined },
    { Measure: 'Index keys examined', Before: result.before.totalKeysExamined, After: result.after.totalKeysExamined },
    { Measure: 'Results returned', Before: result.before.nReturned, After: result.after.nReturned },
    { Measure: 'Execution time (ms)', Before: result.before.executionTimeMillis, After: result.after.executionTimeMillis }
  ]);
  console.log(
    `Examined ${result.before.totalDocsExamined.toLocaleString()} documents before, ` +
    `${result.after.totalDocsExamined.toLocaleString()} after.`
  );
}

async function run() {
  if (!process.env.MONGODB_URI) {
    throw new Error('Set MONGODB_URI in .env before running the search index demo.');
  }
  const search = process.argv[2]?.trim() || 'Porto';
  if (search.length > 80) throw new Error('Search must be 80 characters or fewer.');

  const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  try {
    await client.connect();
    const collection = await ensureListingsCopy(client);
    const result = await compareSearchIndex(collection, search);
    printComparison(result);
  } finally {
    await client.close();
  }
}

if (require.main === module) {
  run().catch(error => {
    console.error('Search index demo failed:', error.message);
    process.exitCode = 1;
  });
}

module.exports = {
  buildSearchFilter,
  compareSearchIndex,
  ensureListingsCopy,
  ensureSearchIndex,
  getListingsCollection,
  searchIndexName,
  searchLimit,
  searchProjection,
  searchSort
};
