import express from 'express';
import path from 'path';
import dotenv from 'dotenv';
import { apiRouter } from './src/server/apiRouter.ts';

dotenv.config();

const app = express();
const port = process.env.PORT || 3000;

// Mount secure backend API routes
app.use('/api', apiRouter);

// Serve static frontend in production
const distPath = path.resolve(process.cwd(), 'dist');
app.use(express.static(distPath));

app.get('*', (_req, res) => {
  res.sendFile(path.resolve(distPath, 'index.html'));
});

app.listen(port, () => {
  console.log(`ALMASA AI CV Screening server running on port ${port}`);
});
