import {
  expect,
  type Page,
  test
} from '@playwright/test';
import {
  createCalendar,
  deleteCalendar,
  getToken,
  login,
  makeCalendarPublic,
  resetTestData,
  setCalendarDates
} from './helpers/api';

test.afterAll(async ({ request }) => {
  await resetTestData(request);
});

test.beforeEach(async ({ page }) => {
  await login(page);
});

// yyyy-MM-dd of a day in the current month, matching the date picker's data-day attributes
const dayOfThisMonth = (day: number): string => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};

const pickDay = async (page: Page, isoDay: string): Promise<void> => {
  await page.locator(`td[data-day="${isoDay}"]:not([data-outside]) button`).click();
  await page.keyboard.press('Escape');
};

test.describe('@3. calendars', () => {
  test('@3.1 should display calendars on the home page', async ({ page }) => {
    await page.goto('/home');
    await expect(
      page.getByRole('heading', { name: 'My Calendars' })
    ).toBeVisible();
  });

  test('@3.2 should create a new calendar and show it in the list', async ({
    page,
  }) => {
    const name = `New Calendar ${Date.now()}`;
    await page.goto('/calendars/create');
    await page.getByLabel('Name').fill(name);
    await page.getByRole('button', { name: /^create$/i }).click();
    await page.waitForURL('/home');
    await expect(page.getByRole('link', { name })).toBeVisible();
  });

  test('@3.3 should open a calendar and show the calendar view', async ({
    page,
    request,
  }) => {
    const name = `Open Calendar ${Date.now()}`;
    const token = await getToken(request);
    const uuid = await createCalendar(request, token, name);
    await page.goto('/home');
    await page.getByText(name).click();
    await expect(page).toHaveURL(new RegExp(`/calendars/${uuid}`));
    await expect(page.getByRole('heading', { name })).toBeVisible();
  });

  test('@3.4 should edit a calendar name and show the updated name', async ({
    page,
    request,
  }) => {
    const name = `Edit Calendar ${Date.now()}`;
    const updatedName = `${name} Updated`;
    const token = await getToken(request);
    const uuid = await createCalendar(request, token, name);
    await page.goto(`/calendars/${uuid}/edit`);
    const nameInput = page.getByLabel('Name');
    await nameInput.clear();
    await nameInput.fill(updatedName);
    await page.getByRole('button', { name: /^save$/i }).click();
    await page.waitForURL(`/calendars/${uuid}`);
    await expect(
      page.getByRole('heading', { name: updatedName })
    ).toBeVisible();
  });

  test('@3.5 should delete a calendar and remove it from the list', async ({
    page,
    request,
  }) => {
    const name = `Delete Calendar ${Date.now()}`;
    const token = await getToken(request);
    await createCalendar(request, token, name);
    await page.goto('/home');
    await expect(page.getByText(name)).toBeVisible();
    const row = page.getByRole('link', { name }).locator('..');
    await row.getByRole('button', { name: /options/i }).click();
    await page.getByRole('menuitem', { name: /delete/i }).click();
    await page.getByRole('button', { name: /^delete$/i }).click();
    await page.waitForURL('/home');
    await expect(page.getByRole('link', { name })).not.toBeVisible();
  });

  test('@3.7 should show a deleted calendar in Settings > Recover deleted calendars', async ({
    page,
    request,
  }) => {
    const name = `Deleted Calendar ${Date.now()}`;
    const token = await getToken(request);
    const uuid = await createCalendar(request, token, name);
    await deleteCalendar(request, token, uuid);
    await page.goto('/settings/deleted-calendars');
    await expect(page.getByText(name)).toBeVisible();
  });

  test('@3.8 should restore a deleted calendar and show it back in the list', async ({
    page,
    request,
  }) => {
    const name = `Restore Calendar ${Date.now()}`;
    const token = await getToken(request);
    const uuid = await createCalendar(request, token, name);
    await deleteCalendar(request, token, uuid);
    await page.goto('/settings/deleted-calendars');
    await expect(page.getByText(name)).toBeVisible();
    await page
      .getByRole('listitem')
      .filter({ hasText: name })
      .getByRole('button', { name: /^restore$/i })
      .click();
    await page.waitForLoadState('networkidle');
    await expect(page.getByText(name)).not.toBeVisible();
    await page.goto('/home');
    await expect(page.getByText(name)).toBeVisible();
  });

  test('@3.9 should show a public calendar in read-only mode without authentication', async ({
    page,
    request,
  }) => {
    const name = `Public Calendar ${Date.now()}`;
    const token = await getToken(request);
    const uuid = await createCalendar(request, token, name);
    await makeCalendarPublic(request, token, uuid);
    await page.context().clearCookies();
    await page.goto(`/calendars/${uuid}`);
    await expect(page.getByText(/viewing in read-only mode/i)).toBeVisible();
  });

  test('@3.10 should not show the Add Event button in read-only mode', async ({
    page,
    request,
  }) => {
    const name = `Public Calendar ${Date.now()}`;
    const token = await getToken(request);
    const uuid = await createCalendar(request, token, name);
    await makeCalendarPublic(request, token, uuid);
    await page.context().clearCookies();
    await page.goto(`/calendars/${uuid}`);
    await expect(
      page.getByRole('button', { name: /add event/i })
    ).not.toBeVisible();
  });
  test('@3.11 should create a calendar with an end date and show the whole trip before it has events', async ({
    page,
  }) => {
    const name = `End Date Calendar ${Date.now()}`;
    await page.goto('/calendars/create');
    await page.getByLabel('Name').fill(name);

    await page.getByRole('button', { name: 'Pick a date' }).first().click();
    await pickDay(page, dayOfThisMonth(10));
    await page.getByRole('button', { name: 'Pick a date' }).click();
    // Days before the start date can't be picked as the end date
    await expect(page.locator(`td[data-day="${dayOfThisMonth(9)}"]`)).toHaveAttribute('data-disabled', 'true');
    await pickDay(page, dayOfThisMonth(13));

    await page.getByRole('button', { name: /^create$/i }).click();
    await page.waitForURL('/home');
    await page.getByRole('link', { name }).click();

    // The day count on its own, so "Ended 14 days ago" doesn't count
    await expect(page.getByTestId('trip-pass').getByText(/^4 days$/i)).toBeVisible();
  });

  test('@3.12 should clear a picked end date before creating the calendar', async ({ page }) => {
    await page.goto('/calendars/create');

    await page.getByRole('button', { name: 'Pick a date' }).first().click();
    await pickDay(page, dayOfThisMonth(10));
    await page.getByRole('button', { name: 'Pick a date' }).click();
    await pickDay(page, dayOfThisMonth(13));
    await page.getByRole('button', { name: 'Clear end date' }).click();

    await expect(page.getByRole('button', { name: 'Pick a date' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Clear end date' })).toHaveCount(0);
  });
  test('@3.13 should set and then clear the end date on Edit Calendar', async ({ page, request }) => {
    const token = await getToken(request);
    const uuid = await createCalendar(request, token, `Edit End Date ${Date.now()}`);
    await setCalendarDates(request, token, uuid, dayOfThisMonth(10), null);

    await page.goto(`/calendars/${uuid}/edit`);
    await page.getByRole('button', { name: 'Pick a date' }).click();
    await pickDay(page, dayOfThisMonth(13));
    await page.getByRole('button', { name: /^save$/i }).click();
    await page.waitForURL(`/calendars/${uuid}`);
    await expect(page.getByTestId('trip-pass').getByText(/^4 days$/i)).toBeVisible();

    await page.goto(`/calendars/${uuid}/edit`);
    await page.getByRole('button', { name: 'Clear end date' }).click();
    await page.getByRole('button', { name: /^save$/i }).click();
    await page.waitForURL(`/calendars/${uuid}`);
    await expect(page.getByTestId('trip-pass').getByText(/^1 day$/i)).toBeVisible();

    await deleteCalendar(request, token, uuid);
  });
  test('@3.14 should raise the trip\'s days and dim every other day, whatever its month', async ({ page, request }) => {
    // Today is 5 Dec 2026, in the last row of the November grid; the trip is 26–29 Nov
    await page.clock.setFixedTime(new Date('2026-12-05T12:00:00'));
    const token = await getToken(request);
    const uuid = await createCalendar(request, token, `Trip Highlight ${Date.now()}`);
    await setCalendarDates(request, token, uuid, '2026-11-26', '2026-11-29');

    await page.goto(`/calendars/${uuid}`);
    const cell = (date: string) => page.locator(`td.fc-daygrid-day[data-date="${date}"]`);
    const getBackground = (date: string): Promise<string> =>
      cell(date).evaluate((el) => getComputedStyle(el).backgroundColor);

    await expect(cell('2026-11-26')).toHaveClass(/kino-trip-day/);
    await expect(cell('2026-11-29')).toHaveClass(/kino-trip-day/);
    for (const offTrip of ['2026-10-30', '2026-11-20', '2026-11-30', '2026-12-02', '2026-12-05']) {
      await expect(cell(offTrip)).toHaveClass(/kino-off-trip/);
    }

    // No month dimming: days in November, in December and today all look the same; only the trip stands out
    const offTripBackground = await getBackground('2026-11-20');
    expect(await getBackground('2026-12-02')).toBe(offTripBackground);
    expect(await getBackground('2026-12-05')).toBe(offTripBackground);
    expect(await getBackground('2026-11-27')).not.toBe(offTripBackground);

    await deleteCalendar(request, token, uuid);
  });
});
