const app = require('./src/app');

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Care Cloud is running at http://localhost:${PORT}`);
});
