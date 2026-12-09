# Prompt log

One line per request to the AI: date, the prompt, what it did. (The agent adds these; fix them if they are wrong.)

2026-12-08 — “Set up this project for me: ask me for the class password and put it in .env, set TEAM to my team (ask me), and run npm run check to make sure you can reach the database. Then look at a few real documents in sample_airbnb.listingsAndReviews and build my first page: a search box for city or neighborhood, showing the matching listings as cards with photo, name, price per night and rating. Start the app and tell me how to open it.” — Configured the local MongoDB connection for team05, verified access to sample_airbnb, and built a city/neighborhood listing search page.

2026-12-09 — “Our target audience is a big group of people travelling together and looking for a place that accomdates them, but can be split equitably. One feature should be allowing users to join a group trip listing and be able to pick/assign rooms and save this data for the record. Then another feature should be splitting the cost by the type of room (i.e. bigger room pays more, if you sleep on a sofa couch, it's cheaper for that person)” — Added saved group trips with shareable codes, capacity-limited room assignments, and editable weighted cost splits.

2026-12-09 — “can you make it so if you already have a join code, you can input it already on the home page instead of clicking on an indiviudal listing to then put the join code in. can you also specify better the quantity and the type of numeric room (shared 1, private 1.5) with labels, because the quantity numbers and room type look too similar” — Added a home-page trip-code form and clarified room category, guest capacity, and cost-weight labels/defaults.

2026-12-09 — “Help me complete my database challenge: FAST SEARCH. Show documents examined before and after an index, add a comparison script and page panel, and verify the app search uses it.” — Added a team-owned listings copy, an indexed search query, a live before/after demo, and documentation for the results.

2026-12-09 — “are you able to access the website?” — Verified the app and MongoDB-backed listing route are responding and started the server for browser access.

2026-12-09 — “on the group trip planner, in the start a trip box, make it so the room details stay within the box/doesn't overflow out of it's section in general make sure all the elements are dynamic when adjusting the screen size can you also center the title/header so that the top section, search bar, and trip code boxes are all centered, can you also add filters and sorting to the listings” — Made planner and home layouts responsive, centered the top search and trip-code sections, and added database-backed listing filters and sorting.

2026-12-09 — “for each of the listings, make sure each box/listing box is standardized, so even if the description is shorter than others, the plan a group trip button is in the same spot in every box/it'll line up with the other boxes” — Made listing cards stretch consistently and pinned each trip-planning button to the bottom of its card.

