# Optimizely CMS Hero Banner - Test Cases

**Component:** Hero Banner (the CMS **Jumbotron** block: image, large heading, small heading, button text, button link)
**CMS URL:** https://localhost:5000/Optimizely/CMS/dashboard (editor: `/optimizely/cms`)
**Published base:** `CmsPageComponent.testData.publishedBase` in `data/componentURL.ts`
**Credentials:** `OPTIMIZELY_CMS_USERNAME` / `OPTIMIZELY_CMS_PASSWORD` from `.env` (never committed)
**User story:** none provided
**Automated spec:** `tests/specs/optimizely/cmsHeroBanner.spec.ts` (`@CmsHeroBanner`)
**Page object:** `components/optimizely/cmsHeroBannerComponent.ts`
**Test data:** `HERO_BANNER_DATA` in `data/cmsComponentVariations.ts`
**Run:** `npm run test:cms:hero` (chromium, QA/sandbox only)

> These tests create and publish real content. Run against a QA/sandbox CMS only.
> Created pages and blocks are always retained in the CMS: cleanup is disabled and `CMS_CLEANUP` is ignored.
> Names are prefixed `QA-Auto` and suffixed with a per-run token, so runs never collide.

## Test data

| Field | Value |
|---|---|
| Page name | `QA-Auto Playwright Hero Banner Test Page <token>` (Standard Page, created under Start) |
| Block name | `QA-Auto Automation Hero Banner <token>` |
| Large heading | Welcome to Our Website |
| Small heading (description) | Explore our latest products and services |
| Button text | Explore Now |
| Button link | `/products` |
| Image | existing library asset `logotype.png` |
| Updated values (TC-HB01 modify step) | heading `Updated <heading> <token>`; description `Updated: <description> <token>`; button text `<button text> Today <token>`; image and link unchanged |

## Implemented

### TC-HB01: Create page, author Hero Banner, publish, validate, modify, republish, validate the update
Tags: `@Functional @Modify`. Creates one page for the whole flow.

| Step | Action | Expected result |
|---|---|---|
| 1 | Log in, open the CMS dashboard, go to the Edit view, create a Standard Page under Start | Editor header shows the new page name |
| 2 | Add a new Jumbotron block in the page's *Large content area*; fill image, large heading, small heading, button text and button link | Block is listed in the content area under its name |
| 3 | Check the saved properties in the editor preview | Each authored value reads back as entered |
| 4 | Publish the page (publishes the inline block) | Toolbar Publish button disappears; item shows as published |
| 5 | Open the published page URL | URL returns 200; page title contains the page name |
| 6 | Validate the banner | Banner `div.block.jumbotronblock` is visible; `h1` = heading; `p` = description; CTA text = button text; CTA `href` = `/products` |
| 7 | Validate the image | Banner background image URL contains `logotype`; GET returns 200 with an `image/*` content type |
| 8 | Validate the page health | No console errors, page errors, or failed (4xx/5xx) same-origin requests |
| 9 | Click the button | Browser navigates to `/products` |
| 10 | Return to the editor, open the block from the page's content area (item menu > Edit); change heading, description and button text; read each back | Each updated value is saved |
| 11 | Publish the block | Published in the CMS |
| 12 | Open the published page again | Heading, description and button text show the updated values; image and `href` are unchanged; page health as in step 8; button still navigates to `/products` |

### TC-HB02: Create and publish a standalone Hero Banner block, validate the saved fields
Tags: `@Functional @Block`. No page is created or visited.

| Step | Action | Expected result |
|---|---|---|
| 1 | Toolbar Create (+) > Create Shared Block > Jumbotron; choose the root folder if asked | Create form shows button text and button link as required |
| 2 | Fill button text and button link on the form; create | Block is created and its editor opens |
| 3 | Set image, large heading and small heading in the block editor | Each value reads back as entered |
| 4 | Publish the block | Published in the CMS |
| 5 | Read the text fields back from the open editor | Heading, description, button text and button link match the test data |

Note: the block is not placed on any page, so it is not rendered on the frontend ("This item is not used anywhere").

### TC-HB03: Hero Banner variation "Image Right"
Tags: `@Variation`. **Skipped** (reported, not invented): the Jumbotron has no image-position or layout property.

## Not yet automated (proposed)

| ID | Case | Expected |
|---|---|---|
| TC-HB04 | Required fields blank (button text, button link) | Create is blocked; validation shown |
| TC-HB05 | Draft only (page not published) | Toolbar still shows Publish; page URL does not return 200 |
| TC-HB06 | Add the standalone block (TC-HB02) to an existing page via Select Content | Block listed in the area; renders on the published page |
| TC-HB07 | Hero image missing or removed | Banner renders without a broken image; no console errors |

## Traceability

| Requirement | Cases |
|---|---|
| Create a page from the CMS dashboard / content tree | TC-HB01 steps 1-2 |
| Add the Hero Banner and author all required fields | TC-HB01 steps 2-3, TC-HB02 |
| Publish the page and open it | TC-HB01 steps 4-5 |
| Heading and description are correct | TC-HB01 steps 6 and 12 |
| Image is displayed correctly | TC-HB01 step 7 |
| Button text and navigation | TC-HB01 steps 6, 9 and 12 |
| Component works as expected after an edit | TC-HB01 steps 10-12 |
