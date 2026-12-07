import * as z from 'zod';

import { emailSchema, personNameSchema, phoneSchema } from '../primitives.js';

/** Guest contact details collected by reservations and orders. */
export const contactDetailsSchema = z.strictObject({
  fullName: personNameSchema,
  email: emailSchema,
  phone: phoneSchema,
});
export type ContactDetailsInput = z.input<typeof contactDetailsSchema>;
export type ContactDetails = z.output<typeof contactDetailsSchema>;
