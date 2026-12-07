import type { Response } from 'express';

/** Success envelope shared by every endpoint: `{ "data": … }`. */
export function sendData(res: Response, status: number, data: unknown): void {
  res.status(status).json({ data });
}

/** Paginated envelope: `{ "data": [ … ], "meta": { … } }`. */
export function sendPage(res: Response, page: { items: unknown[]; meta: unknown }): void {
  res.status(200).json({ data: page.items, meta: page.meta });
}
