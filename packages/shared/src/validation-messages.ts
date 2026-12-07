/**
 * Validation messages are i18n keys, not prose. The API returns them verbatim in
 * `error.issues[].message`; the web app translates them with i18next
 * (`t(issue.message)`), so a single schema yields correct TR / EN / EL copy.
 */
export const ValidationMessage = {
  REQUIRED: 'validation.required',
  TOO_SHORT: 'validation.tooShort',
  TOO_LONG: 'validation.tooLong',
  INVALID_TEXT: 'validation.invalidText',
  INVALID_NAME: 'validation.invalidName',
  INVALID_EMAIL: 'validation.invalidEmail',
  INVALID_PHONE: 'validation.invalidPhone',
  INVALID_DATE: 'validation.invalidDate',
  INVALID_DATE_RANGE: 'validation.invalidDateRange',
  INVALID_TIME: 'validation.invalidTime',
  INVALID_TIME_SLOT: 'validation.invalidTimeSlot',
  INVALID_PARTY_SIZE: 'validation.invalidPartySize',
  INVALID_QUANTITY: 'validation.invalidQuantity',
  INVALID_PRICE: 'validation.invalidPrice',
  INVALID_NUMBER: 'validation.invalidNumber',
  INVALID_SLUG: 'validation.invalidSlug',
  INVALID_URL: 'validation.invalidUrl',
  INVALID_POSTAL_CODE: 'validation.invalidPostalCode',
  INVALID_CODE: 'validation.invalidCode',
  INVALID_ID: 'validation.invalidId',
  PRIVACY_NOTICE_REQUIRED: 'validation.privacyNoticeRequired',
  DUPLICATE_VALUES: 'validation.duplicateValues',
  DUPLICATE_ORDER_LINE: 'validation.duplicateOrderLine',
  EMPTY_ORDER: 'validation.emptyOrder',
  TOO_MANY_ITEMS: 'validation.tooManyItems',
  NO_CHANGES: 'validation.noChanges',
  CANCELLATION_REASON_REQUIRED: 'validation.cancellationReasonRequired',
  PASSWORD_TOO_SHORT: 'validation.passwordTooShort',
  PASSWORD_TOO_LONG: 'validation.passwordTooLong',
  PASSWORD_UNCHANGED: 'validation.passwordUnchanged',
} as const;

export type ValidationMessage = (typeof ValidationMessage)[keyof typeof ValidationMessage];
