// Optimizely CMS origin. Defaults to the local site; CI sets CMS_BASE_URL to a CMS reachable from the runner.
const cmsBase = (process.env.CMS_BASE_URL ?? 'https://localhost:5000').replace(/\/$/, '');

export const componentURL = {
  LoginComponent: {
    testData: {
      url: 'https://www.saucedemo.com/',
    },
  },
  OptimizelyLoginComponent: {
    testData: {
      url: `${cmsBase}/optimizely/cms`,
    },
  },
  CmsPageComponent: {
    testData: {
      url: `${cmsBase}/Optimizely/CMS/dashboard`,
      publishedBase: `${cmsBase}/en/`,
    },
  },
  RegisterComponent: {
    testData: {
      url: 'https://sauce-demo.myshopify.com/account/register',
    },
  },
  AddToCartComponent: {
    testData: {
      url: 'https://sauce-demo.myshopify.com/collections/all',
    },
  },
  CartCheckoutComponent: {
    testData: {
      url: 'https://sauce-demo.myshopify.com/collections/all',
    },
  },
  PaymentComponent: {
    testData: {
      url: 'https://sauce-demo.myshopify.com/collections/all',
    },
  },
  LinkDisclaimerComponent: {
    testData: {
      url: '/',
    },
  },
  IndividualKeyFigureComponent: {
    testData: {
      url: 'Develop/Test-Catalyst-Page/Content-Catalyst-Page/QADontDelete/QAAutomation/Sprint10/IndividualKeyFigure',
    },
  },
  HeaderComponent: {
    testData: {
      url: 'about',
    },
  },
  FooterComponent: {
    testData: {
      url: 'about',
    },
  },
  TextWithImageDefaultComponent: {
    testData: {
      url: 'Develop/Test-Catalyst-Page/Content-Catalyst-Page/QADontDelete/QAAutomation/TextWithImage_DefaultStyling',
    },
  },
  TextWithImageLeftComponent: {
    testData: {
      url: 'Develop/Test-Catalyst-Page/Content-Catalyst-Page/QADontDelete/QAAutomation/TextWithImage_imageleft',
    },
  },
  TextWithImageRightComponent: {
    testData: {
      url: 'Develop/Test-Catalyst-Page/Content-Catalyst-Page/QADontDelete/QAAutomation/TextWithImage_ImageRight',
    },
  },
  FullWidthContentDividerComponent: {
    testData: {
      url: 'Develop/Test-Catalyst-Page/Content-Catalyst-Page/QADontDelete/QAAutomation/FullWidthContainer',
    },
  },
  DropdownLinksComponent: {
    testData: {
      url: 'Develop/Test-Catalyst-Page/Content-Catalyst-Page/QADontDelete/QAautomation/Sprint-9/Dropdownlink',
    },
  },
  JobSearchBannerComponent: {
    testData: {
      url: 'Develop/Test-Catalyst-Page/Content-Catalyst-Page/QADontDelete/QAAutomation/JobSearchBanner',
    },
  },
  JobSearchStageComponent: {
    testData: {
      url: 'Develop/Test-Catalyst-Page/Content-Catalyst-Page/QADontDelete/QAAutomation/JobSearchStage',
    },
  },
  JobSearchSideBarComponent: {
    testData: {
      url: 'Develop/Test-Catalyst-Page/Content-Catalyst-Page/QADontDelete/QAAutomation/JobSearchSidebar',
    },
  },
  AbstractTextComponent: {
    testData: {
      url: 'Develop/Test-Catalyst-Page/Content-Catalyst-Page/QADontDelete/QAAutomation/AbstractText',
    },
  },
  HomePageHeroComponent: {
    testData: {
      url: 'Develop/Test-Catalyst-Page/Content-Catalyst-Page/QADontDelete/QAAutomation/HomePageHero',
    },
  },

  QuoteComponent: {
    testData: {
      url: 'Develop/Test-Catalyst-Page/Content-Catalyst-Page/QADontDelete/QAAutomation/QuoteComponent',
    },
  },
  AccordionComponent: {
    testData: {
      url: 'Develop/Test-Catalyst-Page/Content-Catalyst-Page/QADontDelete/QAAutomation/Accordion',
    },
  },
  LinkCollectionComponent: {
    testData: {
      url: 'Develop/Test-Catalyst-Page/Content-Catalyst-Page/QADontDelete/QAAutomation/LinkCollection',
    },
  },
  ProfileCardComponent: {
    testData: {
      url: 'Develop/Test-Catalyst-Page/Content-Catalyst-Page/QADontDelete/QAAutomation/ProfileCard',
    },
  },
  CTAComponent: {
    testData: {
      url: 'Develop/Test-Catalyst-Page/Content-Catalyst-Page/QADontDelete/QAAutomation/CTA',
    },
  },
  StageComponent: {
    testData: {
      url: 'Develop/Test-Catalyst-Page/Content-Catalyst-Page/QADontDelete/QAAutomation/Stage-first-variant',
    },
  },
  SimpleImageComponent: {
    testData: {
      url: 'Develop/Test-Catalyst-Page/Content-Catalyst-Page/QADontDelete/QAAutomation/SimpleImage',
    },
  },
  BannerSVariantComponent: {
    testData: {
      url: 'Develop/Test-Catalyst-Page/Content-Catalyst-Page/QADontDelete/QAAutomation/BannerSVariant',
    },
  },
  BannerMVariantComponent: {
    testData: {
      url: 'Develop/Test-Catalyst-Page/Content-Catalyst-Page/QADontDelete/QAAutomation/BannerMVariant',
    },
  },
  BannerLVariantComponent: {
    testData: {
      url: 'Develop/Test-Catalyst-Page/Content-Catalyst-Page/QADontDelete/QAAutomation/BannerLVariant',
    },
  },
  SharePriceComponent: {
    testData: {
      url: 'about',
    },
  },
  VideoComponent: {
    testData: {
      url: 'Develop/Test-Catalyst-Page/Content-Catalyst-Page/QADontDelete/QAAutomation/Video-Component',
    },
  },
  IndividualTeaserComponent: {
    testData: {
      url: 'Develop/Test-Catalyst-Page/Content-Catalyst-Page/QADontDelete/QAAutomation/IndividualTeaser',
    },
  },
  SocialMediaComponent: {
    testData: {
      url: 'en/',
    },
  },
  FooterBlocksOfLinksComponent: {
    testData: {
      url: 'en/',
    },
  },
  DownloadLinksComponent: {
    testData: {
      url: 'Develop/Test-Catalyst-Page/Content-Catalyst-Page/QADontDelete/QAAutomation/DownloadableLink',
    },
  },
  TeaserGroupComponent: {
    testData: {
      url: 'Develop/Test-Catalyst-Page/Content-Catalyst-Page/QADontDelete/QAAutomation/TeaserGroup',
    },
  },
  MediaGalleryComponent: {
    testData: {
      url: 'Develop/Test-Catalyst-Page/Content-Catalyst-Page/QADontDelete/QAAutomation/MediaGallery',
    },
  },
  BreadcrumbComponent: {
    testData: {
      qa: {
        level1: 'About',
        level2: 'About/Diversity-Equity-and-Inclusion',
        level3: 'Career/Early-Careers',
        level4: 'Career/Early-Careers/Application-and-Preparation-guidance',
        orphanPage: 'Develop/Test-Catalyst-Page/Content-Catalyst-Page/QADontDelete/QAManual/SEO',
      },
      prod: {
        level1: 'about-us',
        level2: 'about-us/diversity-equity-and-inclusion',
        level3: 'Career/Early-Careers',
        level4: 'Career/Early-Careers/application-preparation-guidance',
        orphanPage: 'Develop/Test-Catalyst-Page/Content-Catalyst-Page/QADontDelete/QAManual/SEO',
      },
    },
  },
  ProductGroupComponent: {
    testData: {
      url: 'Develop/Test-Catalyst-Page/Content-Catalyst-Page/QADontDelete/QAAutomation/Product-Group',
    },
  },
  StageJumbotronComponent: {
    testData: {
      url: 'Develop/Test-Catalyst-Page/Content-Catalyst-Page/QADontDelete/QAAutomation/Stage-Variants/StageJumbotron',
    },
  },
  StageFullWidthComponent: {
    testData: {
      url: 'Develop/Test-Catalyst-Page/Content-Catalyst-Page/QADontDelete/QAAutomation/Stage-Variants/StageFullwidth',
    },
  },
  StageFullScreenComponent: {
    testData: {
      url: 'Develop/Test-Catalyst-Page/Content-Catalyst-Page/QADontDelete/QAAutomation/Stage-Variants/StageFullScreen',
    },
  },
  NewsListComponent: {
    testData: {
      url: 'Develop/Test-Catalyst-Page/Content-Catalyst-Page/QADontDelete/QAAutomation/Newslist',
    },
  },
  InfoBoxComponent: {
    testData: {
      url: 'Develop/Test-Catalyst-Page/Content-Catalyst-Page/QADontDelete/QAAutomation/Infobox',
    },
  },
  PageDisclaimerComponent: {
    testData: {
      url: 'Develop/Test-Catalyst-Page/Content-Catalyst-Page/QADontDelete/QAAutomation/Sprint-8/PageDisclaimer',
    },
  },
  LanguageSelectorComponent: {
    testData: {
      url: 'about',
    },
  },
  QuoteCarouselComponent: {
    testData: {
      url: 'Develop/Test-Catalyst-Page/Content-Catalyst-Page/QADontDelete/QAAutomation/sprint10/QuoteCarousel',
    },
  },
  ClassicSiteSearchComponent: {
    testData: {
      url: '/',
    },
  },
  TeaserGridComponent: {
    testData: {
      url: 'Develop/Test-Catalyst-Page/Content-Catalyst-Page/QADontDelete/QAAutomation/Sprint-9/TeaserGrid',
    },
  },
  TeaserGroupFullDetailsComponent: {
    testData: {
      carouselUrl: 'develop/test-catalyst-page/content-catalyst-page/qadontdelete/qaautomation/sprint12/teasergroupfulldetails/carouselvariant',
      gridUrl: 'develop/test-catalyst-page/content-catalyst-page/qadontdelete/qaautomation/sprint12/teasergroupfulldetails/gridvariant',
    },
  },
  IndividualTeaserFullDetailsComponent: {
    testData: {
      url: 'develop/test-catalyst-page/content-catalyst-page/qadontdelete/qaautomation/sprint12/individual-teaser-full-details',
    },
  },
  KeyFiguresGroupComponent: {
    testData: {
      url: 'develop/test-catalyst-page/content-catalyst-page/qadontdelete/qaautomation/sprint12/keyfiguregroup',
    },
  },
};
