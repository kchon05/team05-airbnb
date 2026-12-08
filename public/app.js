const form = document.querySelector('#search-form');
const searchInput = document.querySelector('#search');
const statusMessage = document.querySelector('#status');
const results = document.querySelector('#results');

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

  summary.append(price, rating);
  details.append(location, name, summary);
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
    const response = await fetch(`/api/listings?q=${encodeURIComponent(query)}`);
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'The search failed.');
    }

    if (data.length === 0) {
      statusMessage.textContent = `No listings found for “${query}”. Try another place.`;
      return;
    }

    statusMessage.textContent = `Showing ${data.length} matching listing${data.length === 1 ? '' : 's'}${data.length === 24 ? ' (up to 24)' : ''}.`;
    results.replaceChildren(...data.map(createListingCard));
  } catch (error) {
    statusMessage.textContent = error.message || 'Could not load listings. Please try again.';
  }
});
