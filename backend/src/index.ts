import express, { type Express, type Request, type Response } from 'express';

const app: Express = express();

const PORT = 4000

app.get('/api/health', (req: Request, res: Response) => {
  res.json({ ok: true })
});

app.listen(PORT, (error) => {
  if (error) {
    console.error(error)
    process.exit(1)
  }
  console.log(`API listening on http://localhost:${PORT}`)
});
