import {
  API_BASE_PATH,
  HttpHeader,
  REFRESH_TOKEN_COOKIE_NAME,
  accessTokenResponseSchema,
  apiErrorSchema,
  availabilityQuerySchema,
  availabilitySchema,
  changePasswordSchema,
  dataEnvelopeSchema,
  healthSchema,
  loginSchema,
  menuCategoryAdminSchema,
  menuCategoryCreateSchema,
  menuCategoryUpdateSchema,
  menuItemAdminSchema,
  menuItemAvailabilitySchema,
  menuItemCreateSchema,
  menuItemListQuerySchema,
  menuItemUpdateSchema,
  menuQuerySchema,
  menuSchema,
  orderAdminSchema,
  orderCreateSchema,
  orderListQuerySchema,
  orderLookupSchema,
  orderQuoteRequestSchema,
  orderQuoteSchema,
  orderSchema,
  orderStatusUpdateSchema,
  paginatedSchema,
  reservationAdminSchema,
  reservationAdminUpdateSchema,
  reservationCreateSchema,
  reservationGuestCancelSchema,
  reservationListQuerySchema,
  reservationLookupSchema,
  reservationSchema,
  sessionUserSchema,
  staffCreateSchema,
  staffMemberSchema,
} from '@krokos/shared';
import * as z from 'zod';

/*
 * OpenAPI 3.1 document generated from the same Zod schemas that validate
 * requests at runtime, so the documentation cannot drift from the behaviour.
 * Request bodies use each schema's *input* shape (what a client sends);
 * responses use the *output* shape (what the API returns).
 */

type JsonSchema = Record<string, unknown>;
type Io = 'input' | 'output';

interface OperationSpec {
  readonly method: 'get' | 'post' | 'patch' | 'delete';
  readonly path: string;
  readonly tag: string;
  readonly summary: string;
  readonly description?: string;
  readonly auth?: 'bearer' | 'refreshCookie';
  readonly query?: z.ZodObject;
  readonly pathParams?: readonly string[];
  readonly headers?: readonly { name: string; required: boolean; description: string }[];
  readonly body?: { readonly name: string; readonly schema: z.ZodType };
  readonly success: {
    readonly status: number;
    readonly description: string;
    readonly name?: string;
    readonly schema?: z.ZodType;
  };
  readonly errors: readonly number[];
}

const ERROR_DESCRIPTIONS: Readonly<Record<number, string>> = {
  400: 'Invalid request (see `error.issues`).',
  401: 'Missing, invalid or expired credentials.',
  403: 'Authenticated but not allowed.',
  404: 'Resource not found.',
  409: 'Conflicts with the current state (see `error.code`).',
  413: 'Request body too large.',
  415: 'Request body must be JSON.',
  422: 'Well-formed but violates a business rule (see `error.code`).',
  429: 'Rate limit exceeded; honour `Retry-After`.',
  503: 'A required dependency is unavailable.',
};

function toJsonSchema(schema: z.ZodType, io: Io): JsonSchema {
  const { $schema: _ignored, ...rest } = z.toJSONSchema(schema, {
    io,
    unrepresentable: 'any',
  }) as JsonSchema;
  return rest;
}

class ComponentRegistry {
  readonly schemas: Record<string, JsonSchema> = {};

  ref(name: string, schema: z.ZodType, io: Io): JsonSchema {
    this.schemas[name] ??= toJsonSchema(schema, io);
    return { $ref: `#/components/schemas/${name}` };
  }
}

const id = ['id'] as const;
const admin = `${API_BASE_PATH}/admin`;

const OPERATIONS: readonly OperationSpec[] = [
  // ------------------------------------------------------------------ system
  {
    method: 'get',
    path: `${API_BASE_PATH}/health`,
    tag: 'System',
    summary: 'Liveness and dependency status',
    description:
      'Returns 200 while PostgreSQL is reachable. Redis is optional: when it is down the API keeps working and reports `status: "degraded"`.',
    success: {
      status: 200,
      description: 'Healthy or degraded',
      name: 'Health',
      schema: healthSchema,
    },
    errors: [503],
  },
  // -------------------------------------------------------------------- menu
  {
    method: 'get',
    path: `${API_BASE_PATH}/menu`,
    tag: 'Menu',
    summary: 'Published menu in one language',
    description:
      'Language comes from `?locale=`, falling back to `Accept-Language`, then Turkish. Cached in Redis when available (`X-Cache: HIT|MISS`).',
    query: menuQuerySchema,
    success: { status: 200, description: 'Menu', name: 'Menu', schema: menuSchema },
    errors: [400, 429],
  },
  // ------------------------------------------------------------ reservations
  {
    method: 'get',
    path: `${API_BASE_PATH}/reservations/availability`,
    tag: 'Reservations',
    summary: 'Bookable times for a date and party size',
    query: availabilityQuerySchema,
    success: {
      status: 200,
      description: 'Availability',
      name: 'Availability',
      schema: availabilitySchema,
    },
    errors: [400, 429],
  },
  {
    method: 'post',
    path: `${API_BASE_PATH}/reservations`,
    tag: 'Reservations',
    summary: 'Book a table',
    description:
      'Parties up to the auto-confirm size are CONFIRMED immediately; larger parties stay PENDING until staff call back.',
    body: { name: 'ReservationCreateRequest', schema: reservationCreateSchema },
    success: {
      status: 201,
      description: 'Created',
      name: 'Reservation',
      schema: reservationSchema,
    },
    errors: [400, 409, 415, 422, 429],
  },
  {
    method: 'post',
    path: `${API_BASE_PATH}/reservations/lookup`,
    tag: 'Reservations',
    summary: 'Find a booking by code and e-mail',
    body: { name: 'ReservationLookupRequest', schema: reservationLookupSchema },
    success: {
      status: 200,
      description: 'Reservation',
      name: 'Reservation',
      schema: reservationSchema,
    },
    errors: [400, 404, 429],
  },
  {
    method: 'post',
    path: `${API_BASE_PATH}/reservations/cancel`,
    tag: 'Reservations',
    summary: 'Cancel a booking (guest)',
    body: { name: 'ReservationCancelRequest', schema: reservationGuestCancelSchema },
    success: {
      status: 200,
      description: 'Cancelled',
      name: 'Reservation',
      schema: reservationSchema,
    },
    errors: [400, 404, 409, 429],
  },
  // ------------------------------------------------------------------ orders
  {
    method: 'post',
    path: `${API_BASE_PATH}/orders/quote`,
    tag: 'Orders',
    summary: 'Price a basket on the server',
    description: 'The only source of prices and totals. Clients never send amounts.',
    body: { name: 'OrderQuoteRequest', schema: orderQuoteRequestSchema },
    success: { status: 200, description: 'Quote', name: 'OrderQuote', schema: orderQuoteSchema },
    errors: [400, 429],
  },
  {
    method: 'post',
    path: `${API_BASE_PATH}/orders`,
    tag: 'Orders',
    summary: 'Place an order',
    description:
      'Requires an `Idempotency-Key` (UUID). Retrying with the same key and body returns the original order (200); a different body with the same key is rejected (409).',
    headers: [
      {
        name: 'Idempotency-Key',
        required: true,
        description: 'Client-generated UUID, one per checkout attempt.',
      },
    ],
    body: { name: 'OrderCreateRequest', schema: orderCreateSchema },
    success: {
      status: 201,
      description: 'Created (200 when replayed)',
      name: 'Order',
      schema: orderSchema,
    },
    errors: [400, 409, 415, 422, 429],
  },
  {
    method: 'post',
    path: `${API_BASE_PATH}/orders/lookup`,
    tag: 'Orders',
    summary: 'Track an order by code and e-mail',
    body: { name: 'OrderLookupRequest', schema: orderLookupSchema },
    success: { status: 200, description: 'Order', name: 'Order', schema: orderSchema },
    errors: [400, 404, 429],
  },
  // -------------------------------------------------------------------- auth
  {
    method: 'post',
    path: `${API_BASE_PATH}/auth/login`,
    tag: 'Auth',
    summary: 'Staff sign-in',
    description: `Returns a short-lived access token and sets the \`${REFRESH_TOKEN_COOKIE_NAME}\` httpOnly refresh cookie.`,
    body: { name: 'LoginRequest', schema: loginSchema },
    success: {
      status: 200,
      description: 'Signed in',
      name: 'AccessToken',
      schema: accessTokenResponseSchema,
    },
    errors: [400, 401, 429],
  },
  {
    method: 'post',
    path: `${API_BASE_PATH}/auth/refresh`,
    tag: 'Auth',
    summary: 'Rotate the refresh cookie and get a new access token',
    auth: 'refreshCookie',
    success: {
      status: 200,
      description: 'Refreshed',
      name: 'AccessToken',
      schema: accessTokenResponseSchema,
    },
    errors: [401, 403, 429],
  },
  {
    method: 'post',
    path: `${API_BASE_PATH}/auth/logout`,
    tag: 'Auth',
    summary: 'End this login and clear the refresh cookie',
    auth: 'refreshCookie',
    success: { status: 204, description: 'Signed out' },
    errors: [403],
  },
  {
    method: 'get',
    path: `${API_BASE_PATH}/auth/me`,
    tag: 'Auth',
    summary: 'Current staff member',
    auth: 'bearer',
    success: {
      status: 200,
      description: 'Current user',
      name: 'SessionUser',
      schema: sessionUserSchema,
    },
    errors: [401],
  },
  {
    method: 'post',
    path: `${API_BASE_PATH}/auth/change-password`,
    tag: 'Auth',
    summary: 'Change password (signs out every session)',
    auth: 'bearer',
    body: { name: 'ChangePasswordRequest', schema: changePasswordSchema },
    success: { status: 204, description: 'Password changed' },
    errors: [400, 401, 429],
  },
  // ------------------------------------------------------------- admin: menu
  {
    method: 'get',
    path: `${admin}/menu/categories`,
    tag: 'Admin · Menu',
    summary: 'List categories (all languages)',
    auth: 'bearer',
    success: {
      status: 200,
      description: 'Categories',
      name: 'MenuCategoryAdminList',
      schema: z.array(menuCategoryAdminSchema),
    },
    errors: [401, 403],
  },
  {
    method: 'post',
    path: `${admin}/menu/categories`,
    tag: 'Admin · Menu',
    summary: 'Create a category (ADMIN)',
    auth: 'bearer',
    body: { name: 'MenuCategoryCreateRequest', schema: menuCategoryCreateSchema },
    success: {
      status: 201,
      description: 'Created',
      name: 'MenuCategoryAdmin',
      schema: menuCategoryAdminSchema,
    },
    errors: [400, 401, 403, 409],
  },
  {
    method: 'patch',
    path: `${admin}/menu/categories/{id}`,
    tag: 'Admin · Menu',
    summary: 'Update a category (ADMIN)',
    auth: 'bearer',
    pathParams: id,
    body: { name: 'MenuCategoryUpdateRequest', schema: menuCategoryUpdateSchema },
    success: {
      status: 200,
      description: 'Updated',
      name: 'MenuCategoryAdmin',
      schema: menuCategoryAdminSchema,
    },
    errors: [400, 401, 403, 404, 409],
  },
  {
    method: 'get',
    path: `${admin}/menu/items`,
    tag: 'Admin · Menu',
    summary: 'List dishes (all languages)',
    auth: 'bearer',
    query: menuItemListQuerySchema,
    success: {
      status: 200,
      description: 'Dishes',
      name: 'MenuItemAdminList',
      schema: z.array(menuItemAdminSchema),
    },
    errors: [400, 401, 403],
  },
  {
    method: 'post',
    path: `${admin}/menu/items`,
    tag: 'Admin · Menu',
    summary: 'Create a dish (ADMIN)',
    auth: 'bearer',
    body: { name: 'MenuItemCreateRequest', schema: menuItemCreateSchema },
    success: {
      status: 201,
      description: 'Created',
      name: 'MenuItemAdmin',
      schema: menuItemAdminSchema,
    },
    errors: [400, 401, 403, 409],
  },
  {
    method: 'patch',
    path: `${admin}/menu/items/{id}`,
    tag: 'Admin · Menu',
    summary: 'Update a dish (ADMIN)',
    auth: 'bearer',
    pathParams: id,
    body: { name: 'MenuItemUpdateRequest', schema: menuItemUpdateSchema },
    success: {
      status: 200,
      description: 'Updated',
      name: 'MenuItemAdmin',
      schema: menuItemAdminSchema,
    },
    errors: [400, 401, 403, 404, 409],
  },
  {
    method: 'patch',
    path: `${admin}/menu/items/{id}/availability`,
    tag: 'Admin · Menu',
    summary: 'Mark a dish available / sold out (STAFF)',
    auth: 'bearer',
    pathParams: id,
    body: { name: 'MenuItemAvailabilityRequest', schema: menuItemAvailabilitySchema },
    success: {
      status: 200,
      description: 'Updated',
      name: 'MenuItemAdmin',
      schema: menuItemAdminSchema,
    },
    errors: [400, 401, 403, 404],
  },
  {
    method: 'delete',
    path: `${admin}/menu/items/{id}`,
    tag: 'Admin · Menu',
    summary: 'Archive a dish (ADMIN)',
    description: 'Dishes are archived, never deleted, so past orders keep their references.',
    auth: 'bearer',
    pathParams: id,
    success: {
      status: 200,
      description: 'Archived',
      name: 'MenuItemAdmin',
      schema: menuItemAdminSchema,
    },
    errors: [401, 403, 404],
  },
  // ----------------------------------------------------- admin: reservations
  {
    method: 'get',
    path: `${admin}/reservations`,
    tag: 'Admin · Reservations',
    summary: 'List reservations',
    auth: 'bearer',
    query: reservationListQuerySchema,
    success: {
      status: 200,
      description: 'Page of reservations',
      name: 'ReservationAdminPage',
      schema: paginatedSchema(reservationAdminSchema),
    },
    errors: [400, 401, 403],
  },
  {
    method: 'get',
    path: `${admin}/reservations/{id}`,
    tag: 'Admin · Reservations',
    summary: 'Get a reservation',
    auth: 'bearer',
    pathParams: id,
    success: {
      status: 200,
      description: 'Reservation',
      name: 'ReservationAdmin',
      schema: reservationAdminSchema,
    },
    errors: [401, 403, 404],
  },
  {
    method: 'patch',
    path: `${admin}/reservations/{id}`,
    tag: 'Admin · Reservations',
    summary: 'Change status, area or note',
    auth: 'bearer',
    pathParams: id,
    body: { name: 'ReservationAdminUpdateRequest', schema: reservationAdminUpdateSchema },
    success: {
      status: 200,
      description: 'Updated',
      name: 'ReservationAdmin',
      schema: reservationAdminSchema,
    },
    errors: [400, 401, 403, 404, 409],
  },
  // ----------------------------------------------------------- admin: orders
  {
    method: 'get',
    path: `${admin}/orders`,
    tag: 'Admin · Orders',
    summary: 'List orders',
    auth: 'bearer',
    query: orderListQuerySchema,
    success: {
      status: 200,
      description: 'Page of orders',
      name: 'OrderAdminPage',
      schema: paginatedSchema(orderAdminSchema),
    },
    errors: [400, 401, 403],
  },
  {
    method: 'get',
    path: `${admin}/orders/{id}`,
    tag: 'Admin · Orders',
    summary: 'Get an order',
    auth: 'bearer',
    pathParams: id,
    success: { status: 200, description: 'Order', name: 'OrderAdmin', schema: orderAdminSchema },
    errors: [401, 403, 404],
  },
  {
    method: 'patch',
    path: `${admin}/orders/{id}/status`,
    tag: 'Admin · Orders',
    summary: 'Move an order along its workflow',
    auth: 'bearer',
    pathParams: id,
    body: { name: 'OrderStatusUpdateRequest', schema: orderStatusUpdateSchema },
    success: { status: 200, description: 'Updated', name: 'OrderAdmin', schema: orderAdminSchema },
    errors: [400, 401, 403, 404, 409],
  },
  // ------------------------------------------------------------ admin: staff
  {
    method: 'get',
    path: `${admin}/staff`,
    tag: 'Admin · Staff',
    summary: 'List staff accounts (ADMIN)',
    auth: 'bearer',
    success: {
      status: 200,
      description: 'Staff',
      name: 'StaffMemberList',
      schema: z.array(staffMemberSchema),
    },
    errors: [401, 403],
  },
  {
    method: 'post',
    path: `${admin}/staff`,
    tag: 'Admin · Staff',
    summary: 'Create a staff account (ADMIN)',
    auth: 'bearer',
    body: { name: 'StaffCreateRequest', schema: staffCreateSchema },
    success: {
      status: 201,
      description: 'Created',
      name: 'StaffMember',
      schema: staffMemberSchema,
    },
    errors: [400, 401, 403, 409],
  },
];

function queryParameters(schema: z.ZodObject): JsonSchema[] {
  return Object.entries(schema.shape).map(([name, field]) => {
    const fieldSchema = field as z.ZodType;
    return {
      name,
      in: 'query',
      required: !fieldSchema.safeParse(undefined).success,
      schema: toJsonSchema(fieldSchema, 'output'),
    };
  });
}

function buildOperation(spec: OperationSpec, registry: ComponentRegistry): JsonSchema {
  const parameters: JsonSchema[] = [
    ...(spec.pathParams ?? []).map((name) => ({
      name,
      in: 'path',
      required: true,
      schema: { type: 'string', format: 'uuid' },
    })),
    ...(spec.query ? queryParameters(spec.query) : []),
    ...(spec.headers ?? []).map((header) => ({
      name: header.name,
      in: 'header',
      required: header.required,
      description: header.description,
      schema: { type: 'string', format: 'uuid' },
    })),
  ];

  const successResponse: JsonSchema = { description: spec.success.description };
  if (spec.success.schema && spec.success.name) {
    successResponse['content'] = {
      'application/json': {
        schema: registry.ref(
          `${spec.success.name}Response`,
          dataEnvelopeSchema(spec.success.schema),
          'output',
        ),
      },
    };
  }

  const responses: Record<string, JsonSchema> = { [String(spec.success.status)]: successResponse };
  for (const status of spec.errors) {
    responses[String(status)] = { $ref: `#/components/responses/Error${status}` };
  }
  responses['500'] = { $ref: '#/components/responses/Error500' };

  return {
    tags: [spec.tag],
    summary: spec.summary,
    ...(spec.description ? { description: spec.description } : {}),
    operationId: `${spec.method}${spec.path
      .replace(API_BASE_PATH, '')
      .split('/')
      .filter(Boolean)
      .map((segment) =>
        segment
          .replace(/[{}]/g, '')
          .replace(/(^|-)([a-z])/g, (_, __, c: string) => c.toUpperCase()),
      )
      .join('')}`,
    ...(parameters.length > 0 ? { parameters } : {}),
    ...(spec.body
      ? {
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: registry.ref(spec.body.name, spec.body.schema, 'input'),
              },
            },
          },
        }
      : {}),
    ...(spec.auth === 'bearer' ? { security: [{ bearerAuth: [] }] } : {}),
    ...(spec.auth === 'refreshCookie' ? { security: [{ refreshCookie: [] }] } : {}),
    responses,
  };
}

export interface OpenApiOptions {
  readonly version: string;
}

export function buildOpenApiDocument(options: OpenApiOptions): JsonSchema {
  const registry = new ComponentRegistry();
  const paths: Record<string, Record<string, JsonSchema>> = {};
  for (const spec of OPERATIONS) {
    (paths[spec.path] ??= {})[spec.method] = buildOperation(spec, registry);
  }

  const errorRef = registry.ref('ApiError', apiErrorSchema, 'output');
  const errorResponses: Record<string, JsonSchema> = {};
  for (const [status, description] of Object.entries({
    ...ERROR_DESCRIPTIONS,
    500: 'Unexpected server error (details are logged, never returned).',
  })) {
    errorResponses[`Error${status}`] = {
      description,
      content: { 'application/json': { schema: errorRef } },
    };
  }

  return {
    openapi: '3.1.0',
    info: {
      title: 'KROKOS API',
      version: options.version,
      description:
        'Santorini & Aegean Modern Kitchen — menu, reservations, orders and staff administration.\n\n' +
        'All amounts are integer kuruş (1 ₺ = 100). Validation messages are i18n keys. ' +
        `Every response carries an \`${HttpHeader.REQUEST_ID}\` header for support.`,
    },
    servers: [{ url: '/' }],
    tags: [
      { name: 'System' },
      { name: 'Menu' },
      { name: 'Reservations' },
      { name: 'Orders' },
      { name: 'Auth' },
      { name: 'Admin · Menu' },
      { name: 'Admin · Reservations' },
      { name: 'Admin · Orders' },
      { name: 'Admin · Staff' },
    ],
    paths,
    components: {
      schemas: registry.schemas,
      responses: errorResponses,
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        refreshCookie: { type: 'apiKey', in: 'cookie', name: REFRESH_TOKEN_COOKIE_NAME },
      },
    },
  };
}
