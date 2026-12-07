import {
  Allergen,
  DietaryTag,
  LOCALES,
  PortionUnit,
  UserRole,
  menuCategoryCreateSchema,
  menuItemCreateSchema,
  staffCreateSchema,
  type Locale,
  type MenuCategoryAdmin,
  type MenuItemAdmin,
  type MenuItemCreateInput,
  type StaffCreateInput,
} from '@krokos/shared';
import { useMemo, useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';

import {
  Alert,
  Badge,
  Button,
  Checkbox,
  LoadingBlock,
  SelectField,
  TextArea,
  TextField,
} from '../components/ui';
import { adminApi } from '../lib/api';
import { describeError, zodToFieldErrors, type FieldErrors } from '../lib/errors';
import { formatDateTime, formatMoney, minorToLiraInput, parseLiraToMinor } from '../lib/format';
import { useAdminCategories, useAdminItems, useAdminMutation, useAdminStaff } from '../lib/queries';
import { useLocale } from '../lib/use-locale';
import { AdminPageTitle } from './AdminShell';

type Texts = Record<Locale, string>;
const EMPTY_TEXTS: Texts = { tr: '', en: '', el: '' };

/** Three inputs (TR / EN / EL) for one translatable field. */
function LocalizedInputs({
  label,
  values,
  onChange,
  errors,
  path,
  multiline = false,
}: {
  readonly label: string;
  readonly values: Texts;
  readonly onChange: (values: Texts) => void;
  readonly errors: FieldErrors;
  readonly path: string;
  readonly multiline?: boolean;
}) {
  return (
    <fieldset className="grid gap-3 sm:grid-cols-3">
      <legend className="mb-2 text-sm font-semibold">{label}</legend>
      {LOCALES.map((locale) =>
        multiline ? (
          <TextArea
            key={locale}
            label={locale.toUpperCase()}
            lang={locale}
            value={values[locale]}
            onChange={(event) => onChange({ ...values, [locale]: event.target.value })}
            error={errors[`${path}.${locale}`]}
          />
        ) : (
          <TextField
            key={locale}
            label={locale.toUpperCase()}
            lang={locale}
            value={values[locale]}
            onChange={(event) => onChange({ ...values, [locale]: event.target.value })}
            error={errors[`${path}.${locale}`]}
          />
        ),
      )}
    </fieldset>
  );
}

/* --------------------------------------------------------- item form */

interface ItemDraft {
  categoryId: string;
  slug: string;
  name: Texts;
  description: Texts;
  price: string;
  allergens: Allergen[];
  dietaryTags: DietaryTag[];
  isSignature: boolean;
  isAvailable: boolean;
  sortOrder: string;
  imageUrl: string;
  portionAmount: string;
  portionUnit: PortionUnit;
  kcal: string;
  proteinG: string;
  carbsG: string;
  fatG: string;
  ingredients: Texts;
}

const numberText = (value: number | undefined): string =>
  value === undefined ? '' : String(value);

/** Whole number typed by staff; anything else becomes NaN so the schema reports it. */
const parseWhole = (value: string): number =>
  /^\d+$/.test(value.trim()) ? Number(value.trim()) : Number.NaN;

const isBlank = (...values: readonly string[]): boolean =>
  values.every((value) => value.trim() === '');

const draftFrom = (item: MenuItemAdmin | null, categoryId: string): ItemDraft =>
  item
    ? {
        categoryId: item.categoryId,
        slug: item.slug,
        name: { ...item.name },
        description: { ...item.description },
        price: minorToLiraInput(item.priceMinor),
        allergens: [...item.allergens],
        dietaryTags: [...item.dietaryTags],
        isSignature: item.isSignature,
        isAvailable: item.isAvailable,
        sortOrder: String(item.sortOrder),
        imageUrl: item.imageUrl ?? '',
        portionAmount: numberText(item.portion?.amount),
        portionUnit: item.portion?.unit ?? PortionUnit.G,
        kcal: numberText(item.nutrition?.kcal),
        proteinG: numberText(item.nutrition?.proteinG),
        carbsG: numberText(item.nutrition?.carbsG),
        fatG: numberText(item.nutrition?.fatG),
        ingredients: item.ingredients ? { ...item.ingredients } : { ...EMPTY_TEXTS },
      }
    : {
        categoryId,
        slug: '',
        name: { ...EMPTY_TEXTS },
        description: { ...EMPTY_TEXTS },
        price: '',
        allergens: [],
        dietaryTags: [],
        isSignature: false,
        isAvailable: true,
        sortOrder: '0',
        imageUrl: '',
        portionAmount: '',
        portionUnit: PortionUnit.G,
        kcal: '',
        proteinG: '',
        carbsG: '',
        fatG: '',
        ingredients: { ...EMPTY_TEXTS },
      };

function toggle<T>(list: readonly T[], value: T): T[] {
  return list.includes(value) ? list.filter((entry) => entry !== value) : [...list, value];
}

function ItemForm({
  item,
  categories,
  onDone,
}: {
  readonly item: MenuItemAdmin | null;
  readonly categories: readonly MenuCategoryAdmin[];
  readonly onDone: () => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<ItemDraft>(() => draftFrom(item, categories[0]?.id ?? ''));
  const [errors, setErrors] = useState<FieldErrors>({});
  const save = useAdminMutation((input: MenuItemCreateInput) =>
    item ? adminApi.updateItem(item.id, input) : adminApi.createItem(input),
  );

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const priceMinor = parseLiraToMinor(draft.price);
    const input: MenuItemCreateInput = {
      categoryId: draft.categoryId,
      slug: draft.slug,
      name: draft.name,
      description: draft.description,
      priceMinor: priceMinor ?? -1,
      allergens: draft.allergens,
      dietaryTags: draft.dietaryTags,
      isSignature: draft.isSignature,
      isAvailable: draft.isAvailable,
      sortOrder: Number.parseInt(draft.sortOrder, 10) || 0,
      imageUrl: draft.imageUrl.trim() ? draft.imageUrl.trim() : null,
      portion: isBlank(draft.portionAmount)
        ? null
        : { amount: parseWhole(draft.portionAmount), unit: draft.portionUnit },
      nutrition: isBlank(draft.kcal, draft.proteinG, draft.carbsG, draft.fatG)
        ? null
        : {
            kcal: parseWhole(draft.kcal),
            proteinG: parseWhole(draft.proteinG),
            carbsG: parseWhole(draft.carbsG),
            fatG: parseWhole(draft.fatG),
          },
      ingredients: isBlank(...LOCALES.map((locale) => draft.ingredients[locale]))
        ? null
        : draft.ingredients,
    };
    const parsed = menuItemCreateSchema.safeParse(input);
    if (!parsed.success) {
      setErrors(zodToFieldErrors(t, parsed.error));
      return;
    }
    setErrors({});
    save.mutate(input, { onSuccess: onDone });
  };

  return (
    <form
      noValidate
      onSubmit={submit}
      className="border-saffron/60 bg-surface space-y-6 rounded-2xl border p-5 sm:p-6"
    >
      <h2 className="text-2xl">{item ? t('common.edit') : t('admin.newItem')}</h2>
      <div className="grid gap-4 sm:grid-cols-3">
        <SelectField
          label={t('admin.category')}
          value={draft.categoryId}
          onChange={(event) => setDraft({ ...draft, categoryId: event.target.value })}
          error={errors['categoryId']}
        >
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name.tr}
            </option>
          ))}
        </SelectField>
        <TextField
          label={t('admin.slug')}
          value={draft.slug}
          spellCheck={false}
          onChange={(event) => setDraft({ ...draft, slug: event.target.value })}
          error={errors['slug']}
        />
        <TextField
          label={t('admin.price')}
          inputMode="decimal"
          value={draft.price}
          placeholder="980,00"
          onChange={(event) => setDraft({ ...draft, price: event.target.value })}
          error={errors['priceMinor']}
        />
      </div>
      <LocalizedInputs
        label={t('admin.name')}
        values={draft.name}
        onChange={(name) => setDraft({ ...draft, name })}
        errors={errors}
        path="name"
      />
      <LocalizedInputs
        label={t('admin.description')}
        values={draft.description}
        onChange={(description) => setDraft({ ...draft, description })}
        errors={errors}
        path="description"
        multiline
      />
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">{t('menu.allergens')}</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {Object.values(Allergen).map((allergen) => (
            <Checkbox
              key={allergen}
              label={t(`allergen.${allergen}`)}
              checked={draft.allergens.includes(allergen)}
              onChange={() => setDraft({ ...draft, allergens: toggle(draft.allergens, allergen) })}
            />
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">{t('menu.filters')}</legend>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          {Object.values(DietaryTag).map((tag) => (
            <Checkbox
              key={tag}
              label={t(`dietary.${tag}`)}
              checked={draft.dietaryTags.includes(tag)}
              onChange={() => setDraft({ ...draft, dietaryTags: toggle(draft.dietaryTags, tag) })}
            />
          ))}
        </div>
      </fieldset>
      <fieldset className="space-y-4">
        <legend className="mb-2 text-sm font-semibold">{t('admin.details')}</legend>
        <p className="text-muted text-xs">{t('admin.detailsHint')}</p>
        <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
          <TextField
            label={t('dish.portion')}
            inputMode="numeric"
            optionalLabel={t('common.optional')}
            value={draft.portionAmount}
            onChange={(event) => setDraft({ ...draft, portionAmount: event.target.value })}
            error={errors['portion.amount']}
          />
          <SelectField
            label={t('admin.portionUnit')}
            value={draft.portionUnit}
            onChange={(event) =>
              setDraft({ ...draft, portionUnit: event.target.value as PortionUnit })
            }
          >
            {Object.values(PortionUnit).map((unit) => (
              <option key={unit} value={unit}>
                {t(`dish.unit.${unit}`)}
              </option>
            ))}
          </SelectField>
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {(['kcal', 'proteinG', 'carbsG', 'fatG'] as const).map((key) => (
            <TextField
              key={key}
              label={`${t(`dish.${key}`)} (${key === 'kcal' ? 'kcal' : 'g'})`}
              inputMode="numeric"
              value={draft[key]}
              onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
              error={errors[`nutrition.${key}`]}
            />
          ))}
        </div>
        <LocalizedInputs
          label={t('dish.ingredients')}
          values={draft.ingredients}
          onChange={(ingredients) => setDraft({ ...draft, ingredients })}
          errors={errors}
          path="ingredients"
        />
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
        <TextField
          label={t('admin.imageUrl')}
          type="url"
          optionalLabel={t('common.optional')}
          value={draft.imageUrl}
          onChange={(event) => setDraft({ ...draft, imageUrl: event.target.value })}
          error={errors['imageUrl']}
        />
        <TextField
          label={t('admin.sortOrder')}
          inputMode="numeric"
          value={draft.sortOrder}
          onChange={(event) => setDraft({ ...draft, sortOrder: event.target.value })}
        />
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        <Checkbox
          label={t('admin.signature')}
          checked={draft.isSignature}
          onChange={(event) => setDraft({ ...draft, isSignature: event.target.checked })}
        />
        <Checkbox
          label={t('admin.available')}
          checked={draft.isAvailable}
          onChange={(event) => setDraft({ ...draft, isAvailable: event.target.checked })}
        />
      </div>
      {save.isError ? <Alert tone="error">{describeError(t, save.error)}</Alert> : null}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" busy={save.isPending}>
          {save.isPending ? t('common.saving') : t('common.save')}
        </Button>
        <Button variant="ghost" onClick={onDone}>
          {t('common.cancel')}
        </Button>
      </div>
    </form>
  );
}

/* ----------------------------------------------------- category form */

function CategoryForm({
  category,
  onDone,
}: {
  readonly category: MenuCategoryAdmin | null;
  readonly onDone: () => void;
}) {
  const { t } = useTranslation();
  const [slug, setSlug] = useState(category?.slug ?? '');
  const [name, setName] = useState<Texts>(category ? { ...category.name } : { ...EMPTY_TEXTS });
  const [description, setDescription] = useState<Texts>(
    category?.description ? { ...category.description } : { ...EMPTY_TEXTS },
  );
  const [sortOrder, setSortOrder] = useState(String(category?.sortOrder ?? 0));
  const [isActive, setIsActive] = useState(category?.isActive ?? true);
  const [errors, setErrors] = useState<FieldErrors>({});
  const save = useAdminMutation((input: Parameters<typeof adminApi.createCategory>[0]) =>
    category ? adminApi.updateCategory(category.id, input) : adminApi.createCategory(input),
  );

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const hasDescription = LOCALES.some((locale) => description[locale].trim() !== '');
    const input = {
      slug,
      name,
      description: hasDescription ? description : null,
      sortOrder: Number.parseInt(sortOrder, 10) || 0,
      isActive,
    };
    const parsed = menuCategoryCreateSchema.safeParse(input);
    if (!parsed.success) {
      setErrors(zodToFieldErrors(t, parsed.error));
      return;
    }
    setErrors({});
    save.mutate(input, { onSuccess: onDone });
  };

  return (
    <form
      noValidate
      onSubmit={submit}
      className="border-saffron/60 bg-surface space-y-5 rounded-2xl border p-5 sm:p-6"
    >
      <h2 className="text-2xl">{category ? t('common.edit') : t('admin.newCategory')}</h2>
      <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
        <TextField
          label={t('admin.slug')}
          value={slug}
          spellCheck={false}
          onChange={(event) => setSlug(event.target.value)}
          error={errors['slug']}
        />
        <TextField
          label={t('admin.sortOrder')}
          inputMode="numeric"
          value={sortOrder}
          onChange={(event) => setSortOrder(event.target.value)}
        />
      </div>
      <LocalizedInputs
        label={t('admin.name')}
        values={name}
        onChange={setName}
        errors={errors}
        path="name"
      />
      <LocalizedInputs
        label={t('admin.description')}
        values={description}
        onChange={setDescription}
        errors={errors}
        path="description"
        multiline
      />
      <Checkbox
        label={t('admin.active')}
        checked={isActive}
        onChange={(event) => setIsActive(event.target.checked)}
      />
      {save.isError ? <Alert tone="error">{describeError(t, save.error)}</Alert> : null}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" busy={save.isPending}>
          {t('common.save')}
        </Button>
        <Button variant="ghost" onClick={onDone}>
          {t('common.cancel')}
        </Button>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------ menu page */

type Editing =
  | { kind: 'item'; item: MenuItemAdmin | null }
  | { kind: 'category'; category: MenuCategoryAdmin | null }
  | null;

export function AdminMenuPage() {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const [includeArchived, setIncludeArchived] = useState(false);
  const [editing, setEditing] = useState<Editing>(null);
  const categories = useAdminCategories();
  const items = useAdminItems(includeArchived);
  const availability = useAdminMutation((input: { id: string; isAvailable: boolean }) =>
    adminApi.setAvailability(input.id, input.isAvailable),
  );
  const archive = useAdminMutation((id: string) => adminApi.archiveItem(id));

  const grouped = useMemo(() => {
    const byCategory = new Map<string, MenuItemAdmin[]>();
    for (const item of items.data ?? []) {
      byCategory.set(item.categoryId, [...(byCategory.get(item.categoryId) ?? []), item]);
    }
    return byCategory;
  }, [items.data]);

  const allCategories = categories.data ?? [];

  return (
    <>
      <AdminPageTitle title={t('admin.menu')}>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setEditing({ kind: 'category', category: null })}
          >
            + {t('admin.newCategory')}
          </Button>
          <Button
            size="sm"
            disabled={allCategories.length === 0}
            onClick={() => setEditing({ kind: 'item', item: null })}
          >
            + {t('admin.newItem')}
          </Button>
        </div>
      </AdminPageTitle>

      {editing?.kind === 'item' ? (
        <div className="mb-10">
          <ItemForm
            key={editing.item?.id ?? 'new'}
            item={editing.item}
            categories={allCategories}
            onDone={() => setEditing(null)}
          />
        </div>
      ) : null}
      {editing?.kind === 'category' ? (
        <div className="mb-10">
          <CategoryForm
            key={editing.category?.id ?? 'new'}
            category={editing.category}
            onDone={() => setEditing(null)}
          />
        </div>
      ) : null}

      <Checkbox
        label={t('admin.includeArchived')}
        checked={includeArchived}
        onChange={(event) => setIncludeArchived(event.target.checked)}
      />
      {categories.isPending || items.isPending ? (
        <LoadingBlock label={t('common.loading')} />
      ) : null}
      {categories.isError ? <Alert tone="error">{describeError(t, categories.error)}</Alert> : null}
      {availability.isError || archive.isError ? (
        <Alert tone="error" className="mt-4">
          {describeError(t, availability.error ?? archive.error)}
        </Alert>
      ) : null}

      <div className="mt-6 space-y-10">
        {allCategories.map((category) => (
          <section key={category.id}>
            <div className="border-line flex flex-wrap items-center justify-between gap-3 border-b pb-2">
              <h2 className="text-2xl">
                {category.name[locale]}{' '}
                <span className="text-muted text-base">
                  · {t('admin.itemCount', { count: category.itemCount })}
                </span>
                {!category.isActive ? (
                  <span className="ml-2 align-middle">
                    <Badge tone="fresco">{t('admin.inactive')}</Badge>
                  </span>
                ) : null}
              </h2>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setEditing({ kind: 'category', category })}
              >
                {t('common.edit')}
              </Button>
            </div>
            <ul className="divide-line divide-y">
              {(grouped.get(category.id) ?? []).map((item) => (
                <li
                  key={item.id}
                  className="grid gap-3 py-4 sm:grid-cols-[1fr_auto] sm:items-center"
                >
                  <div className="min-w-0">
                    <p className="break-words font-medium">
                      {item.name[locale]}{' '}
                      {item.isSignature ? (
                        <Badge tone="saffron">{t('menu.signature')}</Badge>
                      ) : null}{' '}
                      {item.archivedAt ? <Badge tone="fresco">{t('admin.archived')}</Badge> : null}
                    </p>
                    <p className="text-muted text-sm tabular-nums">
                      {formatMoney(item.priceMinor, locale)} ·{' '}
                      <span className="font-mono text-xs">{item.slug}</span>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {!item.archivedAt ? (
                      <>
                        <Checkbox
                          label={t('admin.available')}
                          checked={item.isAvailable}
                          disabled={availability.isPending}
                          onChange={(event) =>
                            availability.mutate({ id: item.id, isAvailable: event.target.checked })
                          }
                        />
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setEditing({ kind: 'item', item })}
                        >
                          {t('common.edit')}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-danger"
                          onClick={() => archive.mutate(item.id)}
                        >
                          {t('admin.archive')}
                        </Button>
                      </>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

/* ---------------------------------------------------------------- staff */

export function AdminStaffPage() {
  const { t } = useTranslation();
  const { tag } = useLocale();
  const staff = useAdminStaff();
  const [draft, setDraft] = useState<StaffCreateInput>({
    email: '',
    fullName: '',
    role: UserRole.STAFF,
    password: '',
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const create = useAdminMutation((input: StaffCreateInput) => adminApi.createStaff(input));

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = staffCreateSchema.safeParse(draft);
    if (!parsed.success) {
      setErrors(zodToFieldErrors(t, parsed.error));
      return;
    }
    setErrors({});
    create.mutate(parsed.data, {
      onSuccess: () => setDraft({ email: '', fullName: '', role: UserRole.STAFF, password: '' }),
    });
  };

  return (
    <>
      <AdminPageTitle title={t('admin.staff')} />
      <div className="grid gap-10 xl:grid-cols-[1.4fr_1fr]">
        <section className="min-w-0 overflow-x-auto">
          {staff.isPending ? <LoadingBlock label={t('common.loading')} /> : null}
          {staff.isError ? <Alert tone="error">{describeError(t, staff.error)}</Alert> : null}
          <table className="w-full min-w-[32rem] text-left text-sm">
            <thead className="text-muted text-xs uppercase">
              <tr className="border-line border-b">
                <th className="py-2 pr-4 font-semibold">{t('admin.fullName')}</th>
                <th className="py-2 pr-4 font-semibold">{t('admin.role')}</th>
                <th className="py-2 font-semibold">{t('admin.lastLogin')}</th>
              </tr>
            </thead>
            <tbody className="divide-line divide-y">
              {(staff.data ?? []).map((member) => (
                <tr key={member.id} className={member.isActive ? '' : 'opacity-50'}>
                  <td className="py-3 pr-4">
                    <span className="block font-medium">{member.fullName}</span>
                    <span className="text-muted break-all text-xs">{member.email}</span>
                  </td>
                  <td className="py-3 pr-4">{t(`admin.role${member.role}`)}</td>
                  <td className="text-muted py-3">
                    {member.lastLoginAt
                      ? formatDateTime(member.lastLoginAt, tag, 'Europe/Istanbul')
                      : t('admin.never')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <form
          noValidate
          onSubmit={submit}
          className="border-line bg-surface space-y-4 rounded-2xl border p-5 sm:p-6"
        >
          <h2 className="text-2xl">{t('admin.newStaff')}</h2>
          <TextField
            label={t('admin.fullName')}
            value={draft.fullName}
            onChange={(event) => setDraft({ ...draft, fullName: event.target.value })}
            error={errors['fullName']}
          />
          <TextField
            label={t('admin.email')}
            type="email"
            autoComplete="off"
            value={draft.email}
            onChange={(event) => setDraft({ ...draft, email: event.target.value })}
            error={errors['email']}
          />
          <SelectField
            label={t('admin.role')}
            value={draft.role}
            onChange={(event) =>
              setDraft({ ...draft, role: event.target.value as StaffCreateInput['role'] })
            }
          >
            <option value={UserRole.STAFF}>{t('admin.roleSTAFF')}</option>
            <option value={UserRole.ADMIN}>{t('admin.roleADMIN')}</option>
          </SelectField>
          <TextField
            label={t('admin.password')}
            type="password"
            autoComplete="new-password"
            hint={t('admin.passwordHint')}
            value={draft.password}
            onChange={(event) => setDraft({ ...draft, password: event.target.value })}
            error={errors['password']}
          />
          {create.isError ? <Alert tone="error">{describeError(t, create.error)}</Alert> : null}
          {create.isSuccess ? <Alert tone="success">{t('common.saved')}</Alert> : null}
          <Button type="submit" busy={create.isPending}>
            {t('common.create')}
          </Button>
        </form>
      </div>
    </>
  );
}
