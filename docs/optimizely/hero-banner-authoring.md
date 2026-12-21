# Optimizely CMS: Hero Banner authoring

Test cases: [optimizely-cms-hero-banner.test-cases.md](../test-cases/optimizely/optimizely-cms-hero-banner.test-cases.md).
Page object: `CmsHeroBannerComponent` (`components/optimizely/cmsHeroBannerComponent.ts`, extends `CmsSharedBlockComponent`).
Spec: `tests/specs/optimizely/cmsHeroBanner.spec.ts` (`@CmsHeroBanner`). Data: `HERO_BANNER_DATA` in `data/cmsComponentVariations.ts`.
Run: `npm run test:cms:hero` (QA/sandbox only). Created content is always retained.

Two workflows:
- **TC-HB01 (page):** create a page, author the Hero Banner (Jumbotron) inline in its content area, publish, validate the frontend (heading, description, CTA text and href, image, button navigation), edit and republish, validate the update.
- **TC-HB02 (standalone block):** create the Jumbotron as a shared block (Create (+) > Create Shared Block), publish, read the saved fields back. Not placed on a page, so not rendered on the frontend.

Request mapping: Hero Banner = **Jumbotron** block; heading/description = Large heading/Small heading; CTA = Button text/Button link (`/products`); image = library asset `logotype.png`. The "Image Right" variation is unsupported (no layout property): TC-HB03 is skipped.
