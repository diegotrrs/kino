import { expect, test } from '@playwright/test';
import {
  createCalendar,
  createEvent,
  deleteCalendar,
  getCalendarId,
  getToken,
  login,
  nameDay,
  resetTestData,
  setCalendarDates,
  setCalendarStartDate,
} from './helpers/api';

// Same date convention as the other specs (calendars start "today" on the server)
// Local yyyy-MM-dd, matching the calendar grid's data-date attributes
const toLocalDateKey = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const daysFromToday = (days: number): string => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().split('T')[0];
};

test.afterAll(async ({ request }) => {
  await resetTestData(request);
});

test.beforeEach(async ({ page }) => {
  await login(page);
});

test.describe('@15. day names', () => {
  test('@15.1 should name a day from the "Name this day" pencil, keep it after a reload, and remove it', async ({
    page,
    request,
  }) => {
    const token = await getToken(request);
    const calendarUuid = await createCalendar(request, token, `Day Names Test ${Date.now()}`);
    const calendarId = await getCalendarId(request, token, calendarUuid);
    // An event two days out makes the trip span three days, so unnamed trip days show the marker
    await createEvent(request, token, calendarId, 'Museum', daysFromToday(2));

    await page.goto(`/calendars/${calendarUuid}`);
    await page.getByRole('button', { name: 'Name this day', exact: true }).first().click();
    const input = page.getByPlaceholder('Add a title for this day…');
    await input.fill('Visit to Vatican');
    await input.press('Enter');

    await expect(page.getByRole('button', { name: 'Visit to Vatican' })).toBeVisible();

    await page.reload();
    await expect(page.getByRole('button', { name: 'Visit to Vatican' })).toBeVisible();

    await page.getByRole('button', { name: 'Visit to Vatican' }).click();
    await page.getByRole('button', { name: 'Remove name' }).click();
    await expect(page.getByRole('button', { name: 'Visit to Vatican' })).toHaveCount(0);

    await page.reload();
    await expect(page.getByText('Visit to Vatican')).toHaveCount(0);

    await deleteCalendar(request, token, calendarUuid);
  });

  test('@15.2 should not show the "Name this day" pencil outside the trip', async ({
    page,
    request,
  }) => {
    const token = await getToken(request);
    const calendarUuid = await createCalendar(request, token, `Day Names Range Test ${Date.now()}`);
    const calendarId = await getCalendarId(request, token, calendarUuid);
    await createEvent(request, token, calendarId, 'Museum', daysFromToday(1));

    await page.goto(`/calendars/${calendarUuid}`);

    // Trip = today and tomorrow, so at most two markers; every other day of the month stays clean
    await expect(page.getByRole('button', { name: 'Name this day', exact: true }).first()).toBeVisible();
    expect(await page.getByRole('button', { name: 'Name this day', exact: true }).count()).toBeLessThanOrEqual(2);

    await deleteCalendar(request, token, calendarUuid);
  });

  test('@15.4 should show the "Name this day" pencil and day names on next-month trip days shown in the month grid', async ({
    page,
    request,
  }) => {
    // A trip from two days before the end of this month to the 3rd of next month
    const now = new Date();
    const tripStart = toLocalDateKey(new Date(now.getFullYear(), now.getMonth() + 1, -1));
    const nextMonthDay2 = toLocalDateKey(new Date(now.getFullYear(), now.getMonth() + 1, 2));
    const tripEnd = toLocalDateKey(new Date(now.getFullYear(), now.getMonth() + 1, 3));
    const token = await getToken(request);
    const calendarUuid = await createCalendar(request, token, `Day Names Month Boundary Test ${Date.now()}`);
    const calendarId = await getCalendarId(request, token, calendarUuid);
    await setCalendarStartDate(request, token, calendarUuid, tripStart);
    await createEvent(request, token, calendarId, 'Flight home', tripEnd);
    await nameDay(request, token, calendarUuid, nextMonthDay2, 'Visit to Bruges');

    // The calendar opens on the trip's first month; next month's first days fill its last row
    await page.goto(`/calendars/${calendarUuid}`);
    const tripEndCell = page.locator(`td.fc-daygrid-day[data-date="${tripEnd}"]`);
    await expect(tripEndCell.getByRole('button', { name: 'Name this day', exact: true })).toBeVisible();
    const namedCell = page.locator(`td.fc-daygrid-day[data-date="${nextMonthDay2}"]`);
    await expect(namedCell.getByText('Visit to Bruges')).toBeVisible();

    await deleteCalendar(request, token, calendarUuid);
  });

  test('@15.5 should show the "Name this day" pencil on every day up to the end date of a calendar with no events', async ({
    page,
    request,
  }) => {
    // The 10th to the 13th of this month: four days, all in the month the calendar opens on
    const now = new Date();
    const tripStart = toLocalDateKey(new Date(now.getFullYear(), now.getMonth(), 10));
    const tripEnd = toLocalDateKey(new Date(now.getFullYear(), now.getMonth(), 13));
    const dayAfterTrip = toLocalDateKey(new Date(now.getFullYear(), now.getMonth(), 14));
    const token = await getToken(request);
    const calendarUuid = await createCalendar(request, token, `Day Names End Date Test ${Date.now()}`);
    await setCalendarDates(request, token, calendarUuid, tripStart, tripEnd);

    await page.goto(`/calendars/${calendarUuid}`);

    const marker = { name: 'Name this day', exact: true };
    await expect(page.locator(`td.fc-daygrid-day[data-date="${tripEnd}"]`).getByRole('button', marker)).toBeVisible();
    await expect(page.getByRole('button', marker)).toHaveCount(4);
    await expect(page.locator(`td.fc-daygrid-day[data-date="${dayAfterTrip}"]`).getByRole('button', marker)).toHaveCount(0);

    await deleteCalendar(request, token, calendarUuid);
  });

  test('@15.6 should show only the hovered day\'s pencil', async ({
    page,
    request,
  }) => {
    const now = new Date();
    const tripStart = toLocalDateKey(new Date(now.getFullYear(), now.getMonth(), 10));
    const tripEnd = toLocalDateKey(new Date(now.getFullYear(), now.getMonth(), 13));
    const token = await getToken(request);
    const calendarUuid = await createCalendar(request, token, `Day Names Hover Test ${Date.now()}`);
    await setCalendarDates(request, token, calendarUuid, tripStart, tripEnd);

    await page.goto(`/calendars/${calendarUuid}`);

    // Playwright treats opacity 0 as visible, so check the opacity itself
    const marker = { name: 'Name this day', exact: true };
    const startCell = page.locator(`td.fc-daygrid-day[data-date="${tripStart}"]`);
    const endPencil = page.locator(`td.fc-daygrid-day[data-date="${tripEnd}"]`).getByRole('button', marker);
    await expect(endPencil).toHaveCSS('opacity', '0');

    await startCell.hover();
    await expect(startCell.getByRole('button', marker)).toHaveCSS('opacity', '1');
    await expect(endPencil).toHaveCSS('opacity', '0');

    await deleteCalendar(request, token, calendarUuid);
  });
});

test.describe('@15. day names on phones', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('@15.3 should name a day from the day sheet', async ({
    page,
    request,
  }) => {
    const token = await getToken(request);
    const calendarUuid = await createCalendar(request, token, `Day Names Phone Test ${Date.now()}`);
    const calendarId = await getCalendarId(request, token, calendarUuid);
    await createEvent(request, token, calendarId, 'Museum', daysFromToday(1));

    await page.goto(`/calendars/${calendarUuid}`);
    // On phones, tapping a day (here via its event) opens the day sheet
    await page.locator('.fc-event').first().tap();
    const input = page.getByPlaceholder('Add a title for this day…');
    await input.fill('Visit to Vatican');
    await page.keyboard.press('Escape');

    await expect(page.locator('.fc').getByText('Visit to Vatican')).toBeVisible();

    // Saved when the sheet closed: still there after reloading
    await expect(async () => {
      await page.reload();
      await expect(page.locator('.fc').getByText('Visit to Vatican')).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 15000 });

    await deleteCalendar(request, token, calendarUuid);
  });
});
