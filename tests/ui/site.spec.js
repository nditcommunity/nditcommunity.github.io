const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;

const pages = [
  ['/', 'Neurodivergent-led'],
  ['/about/', 'About'],
  ['/events/', 'Events'],
  ['/event-guide/', 'Event Guide'],
  ['/resources/', 'Resources'],
  ['/library/', 'Our Library'],
  ['/library/interviewing/', 'ND Job Hunt Playbook: Interviewing'],
  ['/library/inclusive-work-culture/', 'Inclusive Work Culture'],
  ['/library/inclusive-hiring/', 'Inclusive Hiring in Tech'],
  ['/library/talent-spotlights/', 'Top Talent Spotlights'],
  ['/media/', 'Media'],
  ['/contact/', 'Contact Us'],
  ['/code-of-conduct/', 'Code of Conduct'],
];

const mockCalendar = async (page) => {
  await page.route('https://calendar.google.com/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<!doctype html><title>Community calendar</title>',
    }),
  );
};

test.describe('core pages', () => {
  for (const [path, heading] of pages) {
    for (const colorScheme of ['light', 'dark']) {
      test(`${heading} loads without accessibility or browser errors in ${colorScheme} mode`, async ({
        page,
      }) => {
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        page.on('console', (message) => {
          if (message.type() === 'error') errors.push(message.text());
        });

        await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
        if (path === '/events/') await mockCalendar(page);

        const response = await page.goto(path);
        await expect(page.getByRole('heading', { level: 1 })).toContainText(heading);
        await expect(page.locator('html')).toHaveClass(new RegExp(colorScheme + '-mode'));
        expect(response?.status()).toBe(200);
        expect(errors).toEqual([]);
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      });
    }
  }

  test('unknown routes display the custom 404 page', async ({ page }) => {
    const response = await page.goto('/this-page-does-not-exist/');
    expect(response?.status()).toBe(404);
  });
});

test.describe('navigation and responsive layout', () => {
  test('Library navigation opens the talks and guides page', async ({ page }) => {
    await page.goto('/');
    const navigation = page.getByRole('navigation', { name: 'Primary navigation' });
    await navigation.getByRole('link', { name: 'Library', exact: true }).click();
    await expect(page).toHaveURL(/\/library\/?$/);
    await expect(navigation.getByRole('link', { name: 'Library', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(page.getByRole('heading', { level: 1, name: 'Our Library' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2 })).toHaveText([
      'Member Handbook',
      'Professional Playbooks',
      'ND Tech Talks',
      'Presentations',
      'Top Talent Spotlights',
    ]);
  });

  test('Library links to a dedicated responsive Top Talent Spotlights directory', async ({ page }) => {
    await page.goto('/library/#top-talent-spotlights');
    const entry = page.locator('#top-talent-spotlights .resource-list > li');
    await expect(entry).toHaveCount(1);
    await expect(page.locator('.spotlight-art')).toHaveCount(0);
    const link = entry.getByRole('link', { name: 'View all Top Talent Spotlights' });
    await link.focus();
    await expect(link).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/library\/talent-spotlights\/$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Top Talent Spotlights' })).toBeVisible();
    const cards = page.locator('#top-talent-spotlights .resource-list > li');
    await expect(cards).toHaveCount(8);
    await expect(cards.first().getByRole('link', { name: 'David Raynor' })).toHaveAttribute(
      'rel',
      'noopener noreferrer',
    );
    await expect(cards.last().getByRole('link', { name: 'Matt Duell' })).toHaveAttribute('target', '_blank');
    await expect(page.locator('.spotlight-portrait').first()).toHaveCSS('filter', 'grayscale(1)');

    for (const [width, columns] of [
      [1280, 2],
      [390, 1],
    ]) {
      await page.setViewportSize({ width, height: 844 });
      const list = page.locator('#top-talent-spotlights .resource-list');
      expect(await list.evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(
        columns,
      );
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    await page.getByRole('link', { name: 'Back to Library' }).click();
    await expect(page).toHaveURL(/\/library\/#top-talent-spotlights$/);
  });

  test('short desktop screens compact the Join body without changing the page shell', async ({ page }) => {
    await page.setViewportSize({ width: 1315, height: 900 });
    await page.goto('/');

    const measureLayout = () =>
      page.evaluate(() => {
        const box = (selector) => document.querySelector(selector).getBoundingClientRect();
        return {
          header: Math.round(box('.site-header').height),
          nav: Math.round(box('.site-nav').height),
          footer: Math.round(box('.site-footer').height),
          homePadding: parseFloat(getComputedStyle(document.querySelector('.home')).paddingTop),
          taglineFont: parseFloat(getComputedStyle(document.querySelector('.tagline')).fontSize),
          pageHeight: document.documentElement.scrollHeight,
          viewportHeight: innerHeight,
          homeBottom: box('.home').bottom,
          footerTop: box('.site-footer').top,
        };
      });

    const normal = await measureLayout();
    await page.setViewportSize({ width: 1315, height: 720 });
    const short = await measureLayout();

    expect(short.header).toBe(normal.header);
    expect(short.nav).toBe(normal.nav);
    expect(short.footer).toBe(normal.footer);
    expect(short.homePadding).toBeLessThan(normal.homePadding);
    expect(short.taglineFont).toBeLessThan(normal.taglineFont);
    expect(short.pageHeight).toBeLessThanOrEqual(short.viewportHeight);
    expect(short.homeBottom).toBeLessThanOrEqual(short.footerTop);

    await page.setViewportSize({ width: 1315, height: 500 });
    const veryShort = await measureLayout();
    expect(veryShort.header).toBe(normal.header);
    expect(veryShort.nav).toBe(normal.nav);
    expect(veryShort.footer).toBe(normal.footer);
    expect(veryShort.pageHeight).toBeLessThanOrEqual(veryShort.viewportHeight);
    expect(veryShort.homeBottom).toBeLessThanOrEqual(veryShort.footerTop);

    await page.setViewportSize({ width: 390, height: 700 });
    const mobileNormal = await measureLayout();
    await page.setViewportSize({ width: 390, height: 500 });
    const mobileShort = await measureLayout();
    expect(mobileShort.header).toBe(mobileNormal.header);
    expect(mobileShort.nav).toBe(mobileNormal.nav);
    expect(mobileShort.footer).toBe(mobileNormal.footer);
    expect(mobileShort.homePadding).toBe(mobileNormal.homePadding);
    expect(mobileShort.taglineFont).toBe(mobileNormal.taglineFont);
  });

  test('keyboard users can skip to the main content', async ({ page }) => {
    await page.goto('/');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('main')).toBeFocused();
  });

  for (const width of [320, 375, 454, 500, 575, 576, 590, 600, 704, 705, 768]) {
    test(`navigation fits without horizontal overflow at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 700 });
      await page.goto('/');

      const dimensions = await page.evaluate(() => ({
        clientWidth: document.documentElement.clientWidth,
        scrollWidth: document.documentElement.scrollWidth,
      }));

      expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth);
      await expect(page.getByRole('button', { name: /Switch to (light|dark) mode/ })).toBeVisible();

      if (width <= 704) {
        const navigation = page.getByRole('navigation', { name: 'Primary navigation' });
        const controls = navigation.locator('a, button');
        await expect(controls).toHaveCount(8);
        const boxes = await controls.evaluateAll((elements) =>
          elements.map((element) => {
            const { x, y, width, height } = element.getBoundingClientRect();
            return {
              text: element.textContent.trim(),
              x,
              y,
              width,
              height,
              clientWidth: element.clientWidth,
              scrollWidth: element.scrollWidth,
              fontStatus: document.fonts.status,
              fits: element.scrollWidth <= element.clientWidth,
            };
          }),
        );
        for (const box of boxes) {
          expect(box.width, JSON.stringify(box)).toBeGreaterThanOrEqual(44);
          expect(box.height, JSON.stringify(box)).toBeGreaterThanOrEqual(44);
          expect(box.fits, JSON.stringify(box)).toBe(true);
        }
        for (let column = 0; column < 4; column += 1) {
          expect(Math.abs(boxes[column].y - boxes[0].y)).toBeLessThan(1);
          expect(Math.abs(boxes[column + 4].y - boxes[4].y)).toBeLessThan(1);
          const firstCenter = boxes[column].x + boxes[column].width / 2;
          const secondCenter = boxes[column + 4].x + boxes[column + 4].width / 2;
          expect(Math.abs(firstCenter - secondCenter)).toBeLessThan(1);
        }
        expect(boxes[4].y).toBeGreaterThan(boxes[0].y);
      }
    });
  }

  test('tablet navigation keeps Events and Library together', async ({ page }) => {
    await page.setViewportSize({ width: 600, height: 700 });
    await page.goto('/');

    const events = await page.getByRole('link', { name: 'Events', exact: true }).boundingBox();
    const library = await page.getByRole('link', { name: 'Library', exact: true }).boundingBox();
    const gap = library.x - (events.x + events.width);

    expect(gap).toBeGreaterThanOrEqual(0);
    expect(gap).toBeLessThan(24);
  });
});

test.describe('theme behavior', () => {
  test('header keeps the brand logo and a quiet, accessible theme control', async ({ page }) => {
    await page.setViewportSize({ width: 1100, height: 800 });
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/');
    const brand = page.getByRole('link', { name: 'Neurodiversity in Tech', exact: true });
    await expect(brand).toHaveAttribute('href', '/');
    await brand.hover();
    await expect(brand).toHaveCSS('text-decoration-line', 'none');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(brand).toBeFocused();
    await expect(brand).toHaveCSS('outline-style', 'solid');
    const logo = brand.locator('img.brand-logo');
    await expect(logo).toHaveAttribute('alt', '');
    expect(await logo.evaluate((image) => image.complete && image.naturalWidth > 0)).toBe(true);
    const theme = page.getByRole('button', { name: 'Switch to dark mode' });
    await expect(theme).toHaveCSS('border-top-color', 'rgba(0, 0, 0, 0)');
    const box = await theme.boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  });

  test('theme toggles and persists after reload', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/');

    await page.getByRole('button', { name: 'Switch to dark mode' }).click();
    await expect(page.locator('html')).toHaveClass(/dark-mode/);
    await page.reload();
    await expect(page.locator('html')).toHaveClass(/dark-mode/);
    await expect(page.getByRole('button', { name: 'Switch to light mode' })).toBeVisible();
    await expect(page.locator('.theme-toggle svg.sun-icon')).toBeVisible();
    await expect(page.locator('.theme-toggle svg.sun-icon')).toHaveAttribute('aria-hidden', 'true');
    await expect(page.locator('.theme-toggle svg.moon-icon')).toBeHidden();
  });

  test('legacy saved theme names are migrated', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('theme', 'night-mode'));
    await page.goto('/');
    await expect(page.locator('html')).toHaveClass(/dark-mode/);
  });

  test('theme works when storage is unavailable', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new Error('Storage unavailable');
        },
      });
    });
    await page.goto('/');
    await page.getByRole('button', { name: /Switch to (light|dark) mode/ }).click();
    await expect(page.locator('html')).toHaveClass(/(light|dark)-mode/);
  });
});

test.describe('page-specific scripts', () => {
  test('pages only load the behavior they use', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('script[src="/scripts/theme.js"]')).toHaveCount(1);
    await expect(page.locator('script[src="/scripts/contact.js"]')).toHaveCount(0);
    await expect(page.locator('script[src="/scripts/calendar.js"]')).toHaveCount(0);

    await page.goto('/contact/');
    await expect(page.locator('script[src="/scripts/contact.js"]')).toHaveCount(1);
    await expect(page.locator('script[src="/scripts/calendar.js"]')).toHaveCount(0);

    await mockCalendar(page);
    await page.goto('/events/');
    await expect(page.locator('script[src="/scripts/calendar.js"]')).toHaveCount(1);
    await expect(page.locator('script[src="/scripts/contact.js"]')).toHaveCount(0);
  });
});

test.describe('contact form', () => {
  test('native validation blocks missing required fields', async ({ page }) => {
    await page.goto('/contact/');
    await page.getByRole('button', { name: 'Send Message' }).click();
    await expect(page.locator('#contact-email')).toBeFocused();
    await expect(page.locator('#contact-email')).toHaveJSProperty('validity.valid', false);
  });

  test('a valid submission shows confirmation and resets the form', async ({ page }) => {
    await page.route('https://docs.google.com/forms/**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: '<!doctype html><title>Submitted</title>',
      }),
    );
    await page.goto('/contact/');
    await page.locator('#contact-email').fill('worker@example.com');
    await page.locator('#contact-message').fill('Hello from the test suite.');
    await page.getByRole('button', { name: 'Send Message' }).click();

    await expect(page.locator('.form-status')).toHaveText('Thanks! Your message has been sent.');
    await expect(page.locator('#contact-email')).toHaveValue('');
    await expect(page.getByRole('button', { name: 'Send Message' })).toBeEnabled();
  });

  test('offline submissions retain the message and explain recovery', async ({ page, context }) => {
    await page.goto('/contact/');
    await page.locator('#contact-email').fill('worker@example.com');
    await page.locator('#contact-message').fill('Please keep this text.');
    await context.setOffline(true);
    await page.getByRole('button', { name: 'Send Message' }).click();

    await expect(page.locator('.form-status')).toContainText('offline');
    await expect(page.locator('#contact-message')).toHaveValue('Please keep this text.');
    await expect(page.getByRole('button', { name: 'Send Message' })).toBeEnabled();
  });
});

test.describe('calendar states', () => {
  test('loading status disappears when the calendar loads', async ({ page }) => {
    await mockCalendar(page);
    await page.goto('/events/');
    await expect(page.locator('.calendar')).toHaveCount(1);
    await expect(page.locator('.calendar-status')).toBeHidden();
    await expect(page.locator('.calendar')).toBeVisible();
  });

  test('calendar failure offers the external fallback', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'onLine', { get: () => false });
    });
    await page.route('https://calendar.google.com/**', (route) => route.abort('failed'));
    await page.goto('/events/');

    await expect(page.locator('.calendar-status')).toContainText('offline');
    await expect(page.getByRole('link', { name: 'Open calendar in a new tab' })).toHaveText('Open Calendar');
    await expect(page.getByRole('link', { name: 'Subscribe to calendar' })).toHaveText('Subscribe');
  });
});

test('guide cards align at desktop widths and remain readable when text grows', async ({ page }) => {
  await page.setViewportSize({ width: 786, height: 900 });
  await page.goto('/library/');
  const heights = await page
    .locator('#professional-playbooks .resource-list li')
    .evaluateAll((cards) => cards.map((card) => Math.round(card.getBoundingClientRect().height)));
  expect(new Set(heights).size).toBe(1);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.addStyleTag({ content: 'html { font-size: 200%; }' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(await page.locator('#professional-playbooks .resource-list li').count()).toBe(4);
  await expect(page.getByRole('heading', { name: 'Inclusive Practices Playbook' })).toBeVisible();
});

test('guide tips remain readable without a carousel', async ({ page }) => {
  for (const slug of ['interviewing', 'inclusive-work-culture', 'inclusive-hiring']) {
    await page.goto('/library/' + slug + '/');
    await expect(page.locator('.guide-tips > li')).toHaveCount(8);
    await expect(page.getByRole('heading', { name: 'Guide text' })).toHaveClass(/visually-hidden/);
    await expect(page.locator('iframe, .guide-slideshow, script[src*="swiper"]')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Back to Library' })).toHaveCount(0);
    await page.setViewportSize({ width: 320, height: 900 });
    await page.addStyleTag({ content: 'html { font-size: 200%; }' });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test('mobile navigation accommodates WCAG text spacing without clipping', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/');
  await page.addStyleTag({
    content:
      '* { line-height: 1.5 !important; letter-spacing: .12em !important; word-spacing: .16em !important; } p { margin-bottom: 2em !important; }',
  });
  const overflow = await page
    .locator('.nav-item')
    .evaluateAll((controls) =>
      controls
        .filter((control) => control.scrollWidth > control.clientWidth + 2)
        .map((control) => control.textContent.trim()),
    );
  expect(overflow).toEqual([]);
});

test('external directory cards keep a consistent column width', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  for (const path of ['/media/', '/resources/']) {
    await page.goto(path);
    const sections = page.locator('.directory-section .resource-list');
    for (const section of await sections.all()) {
      expect(
        await section.evaluate((list) => getComputedStyle(list).gridTemplateColumns.split(' ').length),
      ).toBe(2);
      const widths = await section
        .locator(':scope > li')
        .evaluateAll((cards) => cards.map((card) => Math.round(card.getBoundingClientRect().width)));
      expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(1);
    }
  }
});

test('guide pages rely on the shared navigation instead of redundant back links', async ({ page }) => {
  for (const path of [
    '/code-of-conduct/',
    '/event-guide/',
    '/library/interviewing/',
    '/library/inclusive-hiring/',
    '/library/inclusive-work-culture/',
  ]) {
    await page.goto(path);
    await expect(page.getByRole('link', { name: /Back to (Library|Events)/ })).toHaveCount(0);
    const nav = page.getByRole('navigation', { name: 'Primary navigation' });
    await expect(nav.getByRole('link', { name: 'Library', exact: true })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Events', exact: true })).toBeVisible();
  }
});

test('nested lists do not leave extra gaps between sibling items', async ({ page }) => {
  await page.goto('/code-of-conduct/');
  const nested = page.locator('main li > ul, main li > ol');
  expect(await nested.count()).toBeGreaterThan(0);
  for (const list of await nested.all()) {
    await expect(list).toHaveCSS('margin-bottom', '0px');
  }
  const outer = page.locator('main > ul').first();
  expect(await outer.evaluate((list) => parseFloat(getComputedStyle(list).marginBottom))).toBeGreaterThan(0);
});

test('external links in prose stay visually simple while opening safely in new tabs', async ({ page }) => {
  for (const path of ['/code-of-conduct/', '/event-guide/']) {
    await page.goto(path);
    const links = page.locator("main a[target='_blank']:not(.attribution-link)");
    expect(await links.count()).toBeGreaterThan(0);
    for (const link of await links.all()) {
      expect(await link.evaluate((anchor) => getComputedStyle(anchor, '::after').content)).toBe('none');
      await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }
  }
});

test('whole-card links omit redundant arrows and retain accessible new-tab descriptions', async ({
  page,
}) => {
  for (const path of ['/resources/', '/media/', '/library/']) {
    await page.goto(path);
    const links = page.locator('.resource-card--single-link .resource-card-links a');
    expect(await links.count()).toBeGreaterThan(0);
    for (const link of await links.all()) {
      await expect(link.locator('.resource-card-link-tail')).toHaveCount(0);
      expect(await link.evaluate((anchor) => getComputedStyle(anchor, '::after').content)).toBe('none');
      if ((await link.getAttribute('target')) === '_blank') {
        await expect(link).toHaveAccessibleDescription('Opens in a new tab');
        await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      }
    }
  }
  await page.goto('/code-of-conduct/');
  for (const link of await page.locator('.attribution-link').all()) {
    await expect(link).not.toContainText('↗');
    await expect(link).toHaveAccessibleDescription('Opens in a new tab');
  }
});

test('mobile navigation keeps controls aligned when a label wraps', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/');
  await page.addStyleTag({ content: '.site-nav .nav-item { font-size: 1.05rem; }' });
  const row = page.locator('.nav-secondary .nav-item');
  const bounds = await row.evaluateAll((items) =>
    items.map((item) => ({ y: item.getBoundingClientRect().y, height: item.getBoundingClientRect().height })),
  );
  expect(Math.max(...bounds.map((box) => box.y)) - Math.min(...bounds.map((box) => box.y))).toBeLessThan(1);
  expect(Math.min(...bounds.map((box) => box.height))).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('library section navigation uses compact pills that wrap naturally', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/library/');
  await page.evaluate(() => document.fonts.ready);
  const nav = page.getByRole('navigation', { name: 'Library sections' });
  const links = nav.getByRole('link');
  await expect(links).toHaveCount(5);
  await expect(links.first()).toHaveText('Member Handbook');
  await expect(links.nth(1)).toHaveText('Professional Playbooks');
  const bounds = await links.evaluateAll((elements) =>
    elements.map((link) => {
      const { y, width, height } = link.getBoundingClientRect();
      const style = getComputedStyle(link);
      return { y, width, height, border: style.borderTopWidth, decoration: style.textDecorationLine };
    }),
  );
  const { availableWidth, columnGap } = await nav.evaluate((element) => ({
    availableWidth: element.getBoundingClientRect().width,
    columnGap: parseFloat(getComputedStyle(element).columnGap),
  }));
  let expectedRows = 1;
  let rowWidth = 0;
  for (const bound of bounds) {
    if (rowWidth > 0 && rowWidth + columnGap + bound.width > availableWidth + 0.01) {
      expectedRows++;
      rowWidth = 0;
    }
    rowWidth += (rowWidth ? columnGap : 0) + bound.width;
  }
  expect(new Set(bounds.map((bound) => bound.y)).size).toBe(expectedRows);
  expect(new Set(bounds.map((bound) => bound.width)).size).toBeGreaterThan(1);
  for (const bound of bounds) {
    expect(bound.height).toBeGreaterThanOrEqual(44);
    expect(bound.border).toBe('1px');
    expect(bound.decoration).toBe('none');
  }
  await links.first().hover();
  await expect(links.first()).toHaveCSS('text-decoration-line', 'none');
  await links.first().click();
  await expect(page).toHaveURL(/#member-handbook$/);
  for (const width of [320, 390, 768]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(
      await links.evaluateAll((elements) =>
        elements.every((link) => link.getBoundingClientRect().height >= 44),
      ),
    ).toBe(true);
  }
});

test('single-link resource cards make the full card clickable and preserve keyboard navigation', async ({
  page,
}) => {
  await page.goto('/library/');
  const card = page.locator('#member-handbook .resource-card--single-link').first();
  const link = card.getByRole('link', { name: 'Code of Conduct' });
  await link.focus();
  await expect(link).toBeFocused();
  await expect(card).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/code-of-conduct\/$/);

  await page.goto('/library/');
  await card.click({ position: { x: 12, y: 12 } });
  await expect(page).toHaveURL(/\/code-of-conduct\/$/);

  await page.goto('/library/');
  const unavailable = page.locator('.resource-card--unavailable');
  await expect(unavailable).toContainText('Coming soon');
  await expect(unavailable.getByRole('link')).toHaveCount(0);
});

test('directory link cards have quiet styling and a single full-card destination', async ({ page }) => {
  for (const path of ['/resources/', '/media/']) {
    await page.goto(path);
    const cards = page.locator('.resource-card--single-link');
    expect(await cards.count()).toBeGreaterThan(0);
    for (const card of await cards.all()) {
      await expect(card.locator('a')).toHaveCount(1);
      await expect(card).toHaveCSS('border-left-width', '1px');
      await expect(card).toHaveCSS('box-shadow', 'none');
      const link = card.locator('a');
      await expect(link).toHaveAttribute('target', '_blank');
      await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      expect(await link.evaluate((anchor) => getComputedStyle(anchor, '::before').position)).toBe('absolute');
    }
  }
  await expect(page.locator('.resource-media-type')).toHaveCount(0);
});

test('calendar uses one content-shaped loading state without moving subsequent content', async ({ page }) => {
  let finish;
  const gate = new Promise((resolve) => {
    finish = resolve;
  });
  await page.route('https://calendar.google.com/**', async (route) => {
    await gate;
    await route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<!doctype html><title>Community calendar</title>',
    });
  });
  try {
    await page.goto('/events/', { waitUntil: 'domcontentloaded' });
    const status = page.locator('.calendar-status');
    await expect(status).toBeVisible();
    await expect(status).toHaveClass(/is-loading/);
    await page.evaluate(async () => document.fonts.ready);
    const measure = () =>
      page.evaluate(() => {
        const frame = document.querySelector('.calendar-embed').getBoundingClientRect();
        const below = document.querySelector('#donut-coffee-chats').getBoundingClientRect();
        return { top: frame.top + scrollY, height: frame.height, below: below.top + scrollY };
      });
    const loading = await measure();
    finish();
    await expect(status).toBeHidden();
    await expect(page.locator('.calendar')).toBeVisible();
    expect(await measure()).toEqual(loading);
  } finally {
    finish();
  }
});
