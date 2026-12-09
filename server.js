require('dotenv').config();

const express = require('express');
const { MongoClient } = require('mongodb');
const { randomBytes, randomUUID } = require('crypto');
const path = require('path');
const {
  buildSearchFilter,
  compareSearchIndex,
  ensureListingsCopy,
  ensureSearchIndex,
  getListingsCollection,
  searchLimit,
  searchProjection,
  searchSort
} = require('./scripts/index-demo');

const app = express();
const port = process.env.PORT || 3000;
const mongoUri = process.env.MONGODB_URI;
const databaseName = process.env.MONGODB_DB;
const appDatabaseName = process.env.APP_DB || 'info430_apps';
const team = process.env.TEAM;

if (!mongoUri || !databaseName || !team || !/^[a-zA-Z0-9_-]+$/.test(team)) {
  throw new Error('Set MONGODB_URI, MONGODB_DB, and a valid TEAM in .env.');
}

const client = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 10000 });
const trips = () => client.db(appDatabaseName).collection(`${team}_group_trips`);
const listings = () => getListingsCollection(client);
const listingSorts = {
  recommended: searchSort,
  'price-low': { price: 1, _id: 1 },
  'price-high': { price: -1, _id: 1 },
  rating: { 'review_scores.review_scores_rating': -1, _id: 1 }
};

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json({ limit: '20kb' }));

app.get('/api/listings', async (req, res, next) => {
  const search = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!search) {
    return res.json([]);
  }

  try {
    if (search.length > 80) {
      return res.status(400).json({ error: 'Search must be 80 characters or fewer.' });
    }
    const maxPriceInput = req.query.maxPrice;
    const maxPrice = typeof maxPriceInput === 'string' && maxPriceInput !== ''
      ? Number(maxPriceInput)
      : undefined;
    const minRatingInput = req.query.minRating;
    const minRating = typeof minRatingInput === 'string' && minRatingInput !== ''
      ? Number(minRatingInput)
      : 0;
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'recommended';
    if ((maxPriceInput !== undefined && (maxPrice === undefined || !Number.isFinite(maxPrice) || maxPrice < 0)) ||
        !Number.isInteger(minRating) || minRating < 0 || minRating > 100 ||
        !Object.hasOwn(listingSorts, sort)) {
      return res.status(400).json({ error: 'Use a non-negative maximum price, a minimum rating from 0 to 100, and a valid sort order.' });
    }

    const filter = { ...buildSearchFilter(search) };
    if (maxPrice !== undefined) filter.price = { $lte: maxPrice };
    if (minRating > 0) {
      filter['review_scores.review_scores_rating'] = { $gte: minRating };
    }
    const results = await listings()
      .find(filter, { projection: searchProjection })
      .sort(listingSorts[sort])
      .limit(searchLimit)
      .toArray();

    res.json(results.map(listing => ({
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

app.get('/api/search-stats', async (req, res, next) => {
  const search = typeof req.query.q === 'string' ? req.query.q.trim() : 'Porto';
  if (!search || search.length > 80) {
    return res.status(400).json({ error: 'Enter a search term up to 80 characters.' });
  }

  try {
    const collection = await ensureListingsCopy(client);
    const comparison = await compareSearchIndex(collection, search);
    res.json(comparison);
  } catch (error) {
    next(error);
  }
});

function formatTrip(trip) {
  const roomsById = new Map(trip.rooms.map(room => [room.id, room]));
  const assigned = trip.participants.filter(participant => roomsById.has(participant.roomId));
  const totalCents = Math.round(trip.nightlyPrice * trip.nights * 100);
  const totalWeight = assigned.reduce((sum, participant) => sum + roomsById.get(participant.roomId).weight, 0);
  const shares = new Map();

  if (totalWeight > 0) {
    const allocations = assigned.map(participant => {
      const exactCents = totalCents * roomsById.get(participant.roomId).weight / totalWeight;
      const cents = Math.floor(exactCents);
      shares.set(participant.id, cents);
      return { id: participant.id, fraction: exactCents - cents };
    });
    const remainingCents = totalCents - [...shares.values()].reduce((sum, cents) => sum + cents, 0);
    allocations.sort((a, b) => b.fraction - a.fraction);
    for (let index = 0; index < remainingCents; index += 1) {
      shares.set(allocations[index].id, shares.get(allocations[index].id) + 1);
    }
  }

  const participants = trip.participants.map(participant => ({
    id: participant.id,
    name: participant.name,
    roomId: participant.roomId,
    share: shares.has(participant.id) ? shares.get(participant.id) / 100 : null
  }));

  return {
    code: trip.code,
    tripName: trip.tripName,
    organizerName: trip.organizerName,
    listingId: trip.listingId,
    listingName: trip.listingName,
    nightlyPrice: trip.nightlyPrice,
    nights: trip.nights,
    totalCost: totalCents / 100,
    createdAt: trip.createdAt,
    rooms: trip.rooms.map(room => {
      const occupants = participants.filter(participant => participant.roomId === room.id);
      return {
        ...room,
        occupants,
        available: room.capacity - occupants.length
      };
    }),
    participants
  };
}

app.post('/api/trips', async (req, res, next) => {
  const { listingId, tripName, organizerName, organizerRoomIndex, nights, rooms } = req.body || {};
  const cleanTripName = typeof tripName === 'string' ? tripName.trim() : '';
  const cleanOrganizerName = typeof organizerName === 'string' ? organizerName.trim() : '';
  const stayLength = Number(nights);

  if (typeof listingId !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(listingId) ||
      !cleanTripName || cleanTripName.length > 80 ||
      !cleanOrganizerName || cleanOrganizerName.length > 40 ||
      !Number.isInteger(stayLength) || stayLength < 1 || stayLength > 30 ||
      !Array.isArray(rooms) || rooms.length < 1 || rooms.length > 12) {
    return res.status(400).json({ error: 'Check the trip name, your name, nights, listing, and room details.' });
  }

  const validTypes = new Set(['private', 'shared', 'sofa', 'other']);
  const preparedRooms = [];
  let totalCapacity = 0;
  for (const room of rooms) {
    if (!room || typeof room !== 'object') {
      return res.status(400).json({ error: 'Each room needs a name, room type, capacity, and cost weight.' });
    }
    const name = typeof room.name === 'string' ? room.name.trim() : '';
    const capacity = Number(room.capacity);
    const weight = Number(room.weight);
    if (!name || name.length > 40 || !validTypes.has(room.type) ||
        !Number.isInteger(capacity) || capacity < 1 || capacity > 20 ||
        !Number.isFinite(weight) || weight < 0.1 || weight > 10) {
      return res.status(400).json({ error: 'Each room needs a name, room type, positive capacity, and weight from 0.1 to 10.' });
    }

    totalCapacity += capacity;
    preparedRooms.push({ id: randomUUID(), name, type: room.type, capacity, weight });
  }

  if (totalCapacity > 40 || !Number.isInteger(organizerRoomIndex) ||
      organizerRoomIndex < 0 || organizerRoomIndex >= preparedRooms.length) {
    return res.status(400).json({ error: 'Choose one of the rooms for yourself. A trip can have up to 40 guest spots.' });
  }

  try {
    const listing = await listings().findOne(
      { _id: listingId },
      { projection: { name: 1, price: 1 } }
    );
    if (!listing) {
      return res.status(404).json({ error: 'That listing could not be found.' });
    }

    const nightlyPrice = listing.price ? Number(listing.price.toString()) : NaN;
    if (!Number.isFinite(nightlyPrice) || nightlyPrice < 0) {
      return res.status(400).json({ error: 'This listing does not have a usable price for a trip estimate.' });
    }

    const organizer = {
      id: randomUUID(),
      name: cleanOrganizerName,
      nameKey: cleanOrganizerName.toLocaleLowerCase(),
      roomId: preparedRooms[organizerRoomIndex].id,
      joinedAt: new Date()
    };
    let trip;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      trip = {
        code: randomBytes(4).toString('hex').toUpperCase(),
        tripName: cleanTripName,
        organizerName: cleanOrganizerName,
        listingId,
        listingName: listing.name || 'Unnamed listing',
        nightlyPrice,
        nights: stayLength,
        rooms: preparedRooms,
        participants: [organizer],
        createdAt: new Date()
      };
      try {
        await trips().insertOne(trip);
        return res.status(201).json({ trip: formatTrip(trip) });
      } catch (error) {
        if (error.code !== 11000 || attempt === 2) throw error;
      }
    }
  } catch (error) {
    next(error);
  }
});

app.get('/api/trips/:code', async (req, res, next) => {
  const code = typeof req.params.code === 'string' ? req.params.code.trim().toUpperCase() : '';
  if (!/^[A-F0-9]{8}$/.test(code)) {
    return res.status(400).json({ error: 'Enter the 8-character trip code.' });
  }

  try {
    const trip = await trips().findOne({ code });
    if (!trip) {
      return res.status(404).json({ error: 'No trip found with that code.' });
    }
    res.json({ trip: formatTrip(trip) });
  } catch (error) {
    next(error);
  }
});

app.post('/api/trips/:code/join', async (req, res, next) => {
  const code = typeof req.params.code === 'string' ? req.params.code.trim().toUpperCase() : '';
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const roomId = typeof req.body?.roomId === 'string' ? req.body.roomId : '';
  if (!/^[A-F0-9]{8}$/.test(code) || !name || name.length > 40 || !roomId) {
    return res.status(400).json({ error: 'Enter the trip code, your name, and a room.' });
  }

  try {
    const collection = trips();
    const trip = await collection.findOne({ code });
    if (!trip) {
      return res.status(404).json({ error: 'No trip found with that code.' });
    }
    const room = trip.rooms.find(item => item.id === roomId);
    if (!room) {
      return res.status(400).json({ error: 'Choose a room from this trip.' });
    }

    const nameKey = name.toLocaleLowerCase();
    if (trip.participants.some(participant => participant.nameKey === nameKey)) {
      return res.status(409).json({ error: 'That name is already on this trip. Use a distinct name.' });
    }
    if (trip.participants.filter(participant => participant.roomId === roomId).length >= room.capacity) {
      return res.status(409).json({ error: 'That room is full. Choose another room.' });
    }

    const participant = { id: randomUUID(), name, nameKey, roomId, joinedAt: new Date() };
    const updated = await collection.findOneAndUpdate({
      code,
      $expr: {
        $and: [
          {
            $lt: [
              {
                $size: {
                  $filter: {
                    input: '$participants',
                    as: 'participant',
                    cond: { $eq: ['$$participant.roomId', roomId] }
                  }
                }
              },
              room.capacity
            ]
          },
          {
            $not: [{
              $in: [
                nameKey,
                { $map: { input: '$participants', as: 'participant', in: '$$participant.nameKey' } }
              ]
            }]
          }
        ]
      }
    }, { $push: { participants: participant } }, { returnDocument: 'after' });

    if (!updated) {
      return res.status(409).json({ error: 'The room filled or this name joined while you were choosing. Refresh the trip and try again.' });
    }
    res.status(201).json({ trip: formatTrip(updated) });
  } catch (error) {
    next(error);
  }
});

app.use((error, req, res, next) => {
  console.error('Request failed:', error.message);
  res.status(500).json({ error: 'The request could not be completed. Please try again.' });
});

async function start() {
  await client.connect();
  const listingCollection = await ensureListingsCopy(client);
  await ensureSearchIndex(listingCollection);
  await trips().createIndex({ code: 1 }, { unique: true });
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
