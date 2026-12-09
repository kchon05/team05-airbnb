const form = document.querySelector('#search-form');
const homeTripForm = document.querySelector('#home-trip-form');
const homeTripCodeInput = document.querySelector('#home-trip-code');
const searchInput = document.querySelector('#search');
const maxPriceInput = document.querySelector('#max-price');
const minRatingInput = document.querySelector('#min-rating');
const sortInput = document.querySelector('#sort-by');
const statusMessage = document.querySelector('#status');
const results = document.querySelector('#results');
const searchStatsButton = document.querySelector('#run-search-stats');
const searchStatsStatus = document.querySelector('#search-stats-status');
const searchStatsResults = document.querySelector('#search-stats-results');
const searchStatsSummary = document.querySelector('#search-stats-summary');
const tripDialog = document.querySelector('#trip-dialog');
const createTripSection = document.querySelector('#create-trip-section');
const createTripForm = document.querySelector('#create-trip-form');
const roomList = document.querySelector('#room-list');
const organizerRoom = document.querySelector('#organizer-room');
const findTripForm = document.querySelector('#find-trip-form');
const joinTripForm = document.querySelector('#join-trip-form');
const joinRoom = document.querySelector('#join-room');
const tripCodeInput = document.querySelector('#trip-code');
const tripBoard = document.querySelector('#trip-board');
const tripMessage = document.querySelector('#trip-message');
let selectedListing = null;
let currentTrip = null;

const defaultWeights = { private: 1.5, shared: 1, sofa: 0.6, other: 1 };
const roomTypeNames = {
  private: 'Private room',
  shared: 'Shared room',
  sofa: 'Sofa / couch',
  other: 'Other'
};

function money(amount) {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(amount);
}

function roomField(labelText, control) {
  const field = document.createElement('label');
  field.className = 'room-field';
  const label = document.createElement('span');
  label.textContent = labelText;
  field.append(label, control);
  return field;
}

function addRoomRow(name = '', type = 'private', capacity = 1, weight = defaultWeights[type]) {
  const row = document.createElement('div');
  row.className = 'room-row';

  const roomName = document.createElement('input');
  roomName.className = 'room-name';
  roomName.placeholder = 'Room name';
  roomName.maxLength = 40;
  roomName.value = name;
  roomName.required = true;
  roomName.setAttribute('aria-label', 'Room name');

  const roomType = document.createElement('select');
  roomType.className = 'room-type';
  roomType.setAttribute('aria-label', 'Room type');
  for (const [value, label] of Object.entries(roomTypeNames)) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = `${label} (default ${defaultWeights[value]}× weight)`;
    roomType.append(option);
  }
  roomType.value = type;
  roomType.addEventListener('change', () => {
    row.querySelector('.room-weight').value = defaultWeights[roomType.value];
  });

  const capacityInput = document.createElement('input');
  capacityInput.className = 'room-capacity';
  capacityInput.type = 'number';
  capacityInput.min = '1';
  capacityInput.max = '20';
  capacityInput.value = capacity;
  capacityInput.required = true;
  capacityInput.setAttribute('aria-label', 'Number of people this room fits');

  const weightInput = document.createElement('input');
  weightInput.className = 'room-weight';
  weightInput.type = 'number';
  weightInput.min = '0.1';
  weightInput.max = '10';
  weightInput.step = '0.1';
  weightInput.value = weight;
  weightInput.required = true;
  weightInput.setAttribute('aria-label', 'Room cost weight');

  const remove = document.createElement('button');
  remove.className = 'remove-room';
  remove.type = 'button';
  remove.textContent = 'Remove';
  remove.addEventListener('click', () => {
    row.remove();
    refreshOrganizerRooms();
  });

  row.append(
    roomField('Room name', roomName),
    roomField('Room category', roomType),
    roomField('Spots (people)', capacityInput),
    roomField('Cost weight (×)', weightInput),
    remove
  );
  roomList.append(row);
  refreshOrganizerRooms();
}

function refreshOrganizerRooms() {
  const previous = organizerRoom.value;
  const rows = [...roomList.querySelectorAll('.room-row')];
  organizerRoom.replaceChildren();
  rows.forEach((row, index) => {
    const option = document.createElement('option');
    option.value = String(index);
    option.textContent = row.querySelector('.room-name').value.trim() || `Room ${index + 1}`;
    organizerRoom.append(option);
  });
  if (rows[Number(previous)]) {
    organizerRoom.value = previous;
  }
}

roomList.addEventListener('input', refreshOrganizerRooms);
roomList.addEventListener('change', refreshOrganizerRooms);
document.querySelector('#add-room').addEventListener('click', () => addRoomRow());
document.querySelector('#close-trip-dialog').addEventListener('click', () => tripDialog.close());

function openTripPlanner(listing) {
  selectedListing = listing;
  currentTrip = null;
  createTripForm.reset();
  findTripForm.reset();
  joinTripForm.reset();
  roomList.replaceChildren();
  addRoomRow('Bedroom 1', 'private', 1, 1.5);
  addRoomRow('Sofa bed', 'sofa', 1, 0.6);
  createTripSection.hidden = !listing;
  document.querySelector('#trip-listing').textContent = listing
    ? `Selected stay: ${listing.name} · ${listing.price === null ? 'price unavailable' : `${money(listing.price)} per night`}`
    : 'Enter a trip code to view and join a saved trip.';
  tripMessage.textContent = '';
  tripBoard.hidden = true;
  tripBoard.replaceChildren();
  findTripForm.hidden = false;
  joinTripForm.hidden = true;
  tripDialog.showModal();
}

function renderTripBoard(trip) {
  currentTrip = trip;
  tripBoard.replaceChildren();
  tripBoard.hidden = false;

  const heading = document.createElement('h3');
  heading.textContent = trip.tripName;

  const estimate = document.createElement('p');
  estimate.className = 'trip-estimate';
  estimate.textContent = `${money(trip.totalCost)} estimated for ${trip.nights} night${trip.nights === 1 ? '' : 's'} (${money(trip.nightlyPrice)} per night; fees and taxes not included).`;

  const invite = document.createElement('div');
  invite.className = 'invite-row';
  const codeText = document.createElement('p');
  codeText.textContent = `Share trip code: ${trip.code}`;
  const copyButton = document.createElement('button');
  copyButton.className = 'secondary-button';
  copyButton.type = 'button';
  copyButton.textContent = 'Copy invite link';
  copyButton.addEventListener('click', async () => {
    const inviteUrl = new URL(window.location.href);
    inviteUrl.search = '';
    inviteUrl.searchParams.set('trip', trip.code);
    try {
      await navigator.clipboard.writeText(inviteUrl.toString());
      tripMessage.textContent = 'Invite link copied. Anyone with it can view and join the trip.';
    } catch {
      tripMessage.textContent = `Share this code: ${trip.code}`;
    }
  });
  invite.append(codeText, copyButton);

  const summary = document.createElement('p');
  summary.className = 'trip-listing-summary';
  summary.textContent = `${trip.listingName} · ${trip.participants.length} participant${trip.participants.length === 1 ? '' : 's'}. Shares are recalculated as people join.`;

  const roomHeading = document.createElement('h4');
  roomHeading.textContent = 'Room assignments and cost shares';
  const rooms = document.createElement('div');
  rooms.className = 'assigned-rooms';
  for (const room of trip.rooms) {
    const card = document.createElement('article');
    card.className = 'assigned-room';
    const title = document.createElement('h5');
    title.textContent = `${room.name} · ${roomTypeNames[room.type]} · ${room.weight}× share`;
    const capacity = document.createElement('p');
    capacity.className = 'room-capacity-summary';
    capacity.textContent = `${room.available} of ${room.capacity} spots open`;
    const occupants = document.createElement('ul');
    if (room.occupants.length === 0) {
      const empty = document.createElement('li');
      empty.textContent = 'No one assigned yet';
      occupants.append(empty);
    } else {
      for (const occupant of room.occupants) {
        const item = document.createElement('li');
        item.textContent = `${occupant.name} — ${occupant.share === null ? 'share unavailable' : `${money(occupant.share)} for the stay`}`;
        occupants.append(item);
      }
    }
    card.append(title, capacity, occupants);
    rooms.append(card);
  }

  tripBoard.append(heading, estimate, invite, summary, roomHeading, rooms);
  populateJoinRooms(trip);
}

function populateJoinRooms(trip) {
  joinRoom.replaceChildren();
  const availableRooms = trip.rooms.filter(room => room.available > 0);
  for (const room of availableRooms) {
    const option = document.createElement('option');
    option.value = room.id;
    option.textContent = `${room.name} (${roomTypeNames[room.type]}, ${room.available} spot${room.available === 1 ? '' : 's'} open)`;
    joinRoom.append(option);
  }
  joinTripForm.hidden = availableRooms.length === 0;
  if (availableRooms.length === 0) {
    tripMessage.textContent = 'This trip is full; there are no open room spots.';
  }
}

async function fetchTrip(code) {
  const response = await fetch(`/api/trips/${encodeURIComponent(code)}`);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Could not load this trip.');
  }
  return data.trip;
}

function createListingCard(listing) {
  const card = document.createElement('article');
  card.className = 'card';

  const image = document.createElement('img');
  image.className = 'card-image';
  image.src = listing.picture || '/placeholder.svg';
  image.alt = listing.name;
  image.loading = 'lazy';
  image.addEventListener('error', () => {
    image.src = '/placeholder.svg';
  }, { once: true });

  const details = document.createElement('div');
  details.className = 'card-details';

  const location = document.createElement('p');
  location.className = 'location';
  location.textContent = [listing.neighborhood, listing.city].filter(Boolean).join(' · ');

  const name = document.createElement('h2');
  name.textContent = listing.name;

  const summary = document.createElement('div');
  summary.className = 'summary';

  const price = document.createElement('p');
  price.className = 'price';
  price.textContent = listing.price === null
    ? 'Price unavailable'
    : `$${listing.price.toLocaleString()} / night`;

  const rating = document.createElement('p');
  rating.className = 'rating';
  rating.textContent = listing.rating === null ? 'No rating yet' : `★ ${listing.rating} / 100`;

  const planButton = document.createElement('button');
  planButton.className = 'plan-button';
  planButton.type = 'button';
  planButton.textContent = listing.price === null ? 'Price needed to plan a trip' : 'Plan a group trip';
  planButton.disabled = listing.price === null;
  planButton.addEventListener('click', () => openTripPlanner(listing));

  summary.append(price, rating);
  details.append(location, name, summary, planButton);
  card.append(image, details);
  return card;
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  const query = searchInput.value.trim();
  if (!query) {
    statusMessage.textContent = 'Enter a city or neighborhood to search.';
    results.replaceChildren();
    return;
  }

  statusMessage.textContent = 'Searching listings…';
  results.replaceChildren();

  try {
    const searchParams = new URLSearchParams({ q: query, sort: sortInput.value });
    if (maxPriceInput.value !== '') searchParams.set('maxPrice', maxPriceInput.value);
    if (minRatingInput.value !== '0') searchParams.set('minRating', minRatingInput.value);
    const response = await fetch(`/api/listings?${searchParams}`);
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'The search failed.');
    }

    if (data.length === 0) {
      statusMessage.textContent = `No listings found for “${query}” with these filters. Try changing the filters or searching another place.`;
      return;
    }

    const sortLabel = sortInput.selectedOptions[0].textContent.toLowerCase();
    statusMessage.textContent = `Showing ${data.length} matching listing${data.length === 1 ? '' : 's'}${data.length === 24 ? ' (up to 24)' : ''}, sorted by ${sortLabel}.`;
    results.replaceChildren(...data.map(createListingCard));
  } catch (error) {
    statusMessage.textContent = error.message || 'Could not load listings. Please try again.';
  }
});

searchStatsButton.addEventListener('click', async () => {
  const query = searchInput.value.trim() || 'Porto';
  searchStatsButton.disabled = true;
  searchStatsStatus.textContent = `Comparing the database search for “${query}”…`;
  searchStatsSummary.textContent = '';

  try {
    const response = await fetch(`/api/search-stats?q=${encodeURIComponent(query)}`);
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Could not compare search performance.');
    }

    const rows = [
      ['Winning plan stage', data.before.stage, data.after.stage],
      ['Documents examined', data.before.totalDocsExamined, data.after.totalDocsExamined],
      ['Index keys examined', data.before.totalKeysExamined, data.after.totalKeysExamined],
      ['Results returned', data.before.nReturned, data.after.nReturned],
      ['Execution time (ms)', data.before.executionTimeMillis, data.after.executionTimeMillis]
    ];
    searchStatsResults.replaceChildren(...rows.map(([label, before, after]) => {
      const row = document.createElement('tr');
      const heading = document.createElement('th');
      heading.scope = 'row';
      heading.textContent = label;
      const beforeCell = document.createElement('td');
      beforeCell.textContent = Number.isFinite(before) ? before.toLocaleString() : before;
      const afterCell = document.createElement('td');
      afterCell.textContent = Number.isFinite(after) ? after.toLocaleString() : after;
      row.append(heading, beforeCell, afterCell);
      return row;
    }));
    searchStatsStatus.textContent = `Live database comparison for “${data.query}”.`;
    searchStatsSummary.textContent =
      `Examined ${data.before.totalDocsExamined.toLocaleString()} documents before, ` +
      `${data.after.totalDocsExamined.toLocaleString()} after.`;
  } catch (error) {
    searchStatsStatus.textContent = error.message || 'Could not compare search performance.';
  } finally {
    searchStatsButton.disabled = false;
  }
});

createTripForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (!selectedListing) {
    tripMessage.textContent = 'Start a trip from a listing card first.';
    return;
  }

  const rooms = [...roomList.querySelectorAll('.room-row')].map(row => ({
    name: row.querySelector('.room-name').value.trim(),
    type: row.querySelector('.room-type').value,
    capacity: Number(row.querySelector('.room-capacity').value),
    weight: Number(row.querySelector('.room-weight').value)
  }));
  tripMessage.textContent = 'Saving your trip…';
  try {
    const response = await fetch('/api/trips', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        listingId: selectedListing.id,
        tripName: createTripForm.elements.tripName.value.trim(),
        organizerName: createTripForm.elements.organizerName.value.trim(),
        nights: Number(createTripForm.elements.nights.value),
        rooms,
        organizerRoomIndex: Number(organizerRoom.value)
      })
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Could not create the trip.');
    }

    createTripSection.hidden = true;
    tripCodeInput.value = data.trip.code;
    findTripForm.hidden = true;
    joinTripForm.hidden = true;
    renderTripBoard(data.trip);
    tripMessage.textContent = 'Trip saved. Share the code or invite link with your group.';
  } catch (error) {
    tripMessage.textContent = error.message || 'Could not save your trip. Please try again.';
  }
});

findTripForm.addEventListener('submit', async event => {
  event.preventDefault();
  const code = tripCodeInput.value.trim().toUpperCase();
  tripCodeInput.value = code;
  tripMessage.textContent = 'Looking up trip…';
  try {
    const trip = await fetchTrip(code);
    findTripForm.hidden = true;
    createTripSection.hidden = true;
    renderTripBoard(trip);
    tripMessage.textContent = '';
  } catch (error) {
    tripMessage.textContent = error.message || 'Could not find that trip.';
  }
});

homeTripForm.addEventListener('submit', event => {
  event.preventDefault();
  const code = homeTripCodeInput.value.trim().toUpperCase();
  openTripPlanner(null);
  tripCodeInput.value = code;
  findTripForm.requestSubmit();
});

joinTripForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (!currentTrip) {
    tripMessage.textContent = 'Look up the trip before choosing a room.';
    return;
  }

  tripMessage.textContent = 'Saving your room…';
  try {
    const response = await fetch(`/api/trips/${encodeURIComponent(currentTrip.code)}/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: joinTripForm.elements.name.value.trim(),
        roomId: joinRoom.value
      })
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Could not join this trip.');
    }

    renderTripBoard(data.trip);
    tripMessage.textContent = 'You joined the trip. Your room and cost share are saved.';
  } catch (error) {
    tripMessage.textContent = error.message || 'Could not join the trip. Please try again.';
  }
});

const sharedTripCode = new URLSearchParams(window.location.search).get('trip');
if (sharedTripCode) {
  openTripPlanner(null);
  tripCodeInput.value = sharedTripCode.toUpperCase();
  findTripForm.requestSubmit();
}
