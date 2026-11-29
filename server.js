const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const publicDir = path.join(__dirname, 'public');

// Serve static files (CSS, JS, images) from the /public folder.
// We disable automatic index.html matching so our routes below stay explicit and clear.
app.use(express.static(publicDir, { index: false }));

// Working Route 1: ABYSSAL Public Research Portal (HTTP 200)
app.get('/', (req, res) => {
  res.status(200).sendFile(path.join(publicDir, 'index.html'));
});

// Working Route 2: Transmission Log Archive (HTTP 200)
app.get('/archive', (req, res) => {
  res.status(200).sendFile(path.join(publicDir, 'archive.html'));
});

// Catch-all for any nonexistent path:
// Genuinely returns HTTP 404 Not Found with our custom "The Signal Beneath" page.
app.use((req, res) => {
  res.status(404).sendFile(path.join(publicDir, '404.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`ABYSSAL Station 04 listening on port ${PORT}`);
});
