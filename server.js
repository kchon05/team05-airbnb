require('dotenv').config();

const express = require('express');
const { MongoClient } = require('mongodb');
const path = require('path');

const app = express();
const port = process.env.PORT || 3000;
const mongoUri = process.env.MONGODB_URI;
const databaseName = process.env.MONGODB_DB;

if (!mongoUri || !databaseName) {
  throw new Error('MONGODB_URI and MONGODB_DB must be set in .env.');
}

const client = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 10000 });

app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/listings', async (req, res, next) => {
  const search = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!search) {
    return res.json([]);
  }

  const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const matchingAddress = new RegExp(escapedSearch, 'i');

  try {
    const listings = await client.db(databaseName).collection('listingsAndReviews')
      .find({
        $or: [
          { 'address.market': matchingAddress },
          { 'address.suburb': matchingAddress },
          { 'address.government_area': matchingAddress }
        ]
      }, {
        projection: {
          name: 1,
          price: 1,
          images: 1,
          address: 1,
          review_scores: 1
        }
      })
      .sort({ 'review_scores.review_scores_rating': -1 })
      .limit(24)
      .toArray();

    res.json(listings.map(listing => ({
      id: listing._id.toString(),
      name: listing.name || 'Unnamed listing',
      price: listing.price ? Number(listing.price.toString()) : null,
      picture: listing.images?.picture_url || '',
      city: listing.address?.market || '',
      neighborhood: listing.address?.suburb || listing.address?.government_area || '',
      rating: listing.review_scores?.review_scores_rating ?? null
    })));
  } catch (error) {
    next(error);
  }
});

app.use((error, req, res, next) => {
  console.error('Request failed:', error.message);
  res.status(500).json({ error: 'Could not load listings. Please try again.' });
});

async function start() {
  await client.connect();
  app.listen(port, '0.0.0.0', () => {
    const codespace = process.env.CODESPACE_NAME;
    const forwardingDomain = process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN;
    const url = codespace && forwardingDomain
      ? `https://${codespace}-3000.${forwardingDomain}`
      : `http://localhost:${port}`;
    console.log(`App is running at ${url}`);
  });
}

start().catch(error => {
  console.error('Could not start the app:', error.message);
  process.exitCode = 1;
});
