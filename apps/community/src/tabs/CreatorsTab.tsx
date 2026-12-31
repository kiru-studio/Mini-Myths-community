import type { CreatorCategory, CreatorVideo, SocialLinks } from '@minimyths/contracts';
import { formatRelativeTime, useTranslation } from '@minimyths/localization';
import {
  ChevronIcon,
  GameButton,
  GamePanel,
  GamePicture,
  TabCreatorsIcon,
} from '@minimyths/ui';
import { unityBridge } from '@minimyths/unity-bridge';
import { useEffect, useRef, useState } from 'react';
import { communityHooks, useToast } from '../context/CommunityContext.js';

export interface CreatorsTabProps {
  locale: string;
  links: SocialLinks;
}

const CATEGORIES: CreatorCategory[] = ['All', 'Guides', 'Gameplay', 'Highlights'];

export function CreatorsTab({ locale, links }: CreatorsTabProps) {
  const { t } = useTranslation();
  const { showToast } = useToast();

  const [language, setLanguage] = useState<string>('All');
  const [category, setCategory] = useState<CreatorCategory>('All');
  const [limit, setLimit] = useState<number>(3);
  const [langMenuOpen, setLangMenuOpen] = useState(false);

  const dropdownRef = useRef<HTMLDivElement>(null);

  const featuredQuery = communityHooks.useFeaturedCreatorQuery();
  const videosQuery = communityHooks.useCreatorVideosQuery(language, category, limit);
  const analyticsMutation = communityHooks.useAnalyticsEventMutation();

  useEffect(() => {
    const onDocClick = (ev: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(ev.target as Node)) {
        setLangMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const openVideo = (video: CreatorVideo) => {
    analyticsMutation.mutate({
      eventName: 'creator_video_clicked',
      tab: 'creators',
      metadata: { videoId: video.id, language: video.language, category: video.category },
    });
    try {
      unityBridge.openExternal(video.videoUrl, 'creator_video');
    } catch {
      showToast('Invalid external video URL', 'error');
    }
  };

  const openChannel = (video: CreatorVideo) => {
    analyticsMutation.mutate({
      eventName: 'creator_channel_clicked',
      tab: 'creators',
      metadata: { videoId: video.id, creator: video.creatorName },
    });
    try {
      unityBridge.openExternal(video.creatorChannelUrl, 'creator_channel');
    } catch {
      showToast('Invalid channel URL', 'error');
    }
  };

  const handleLanguageSelect = (lang: string) => {
    setLanguage(lang);
    setLimit(3);
    setLangMenuOpen(false);
    analyticsMutation.mutate({
      eventName: 'creator_filter_changed',
      tab: 'creators',
      metadata: { language: lang, category },
    });
  };

  const handleCategorySelect = (cat: CreatorCategory) => {
    setCategory(cat);
    setLimit(3);
    analyticsMutation.mutate({
      eventName: 'creator_filter_changed',
      tab: 'creators',
      metadata: { language, category: cat },
    });
  };

  const featured = featuredQuery.data?.featured;
  const videos = videosQuery.data?.items ?? [];
  const availableLanguages = videosQuery.data?.availableLanguages ?? ['All'];
  const hasMore = Boolean(videosQuery.data?.nextCursor);
  const isMockMode = import.meta.env.VITE_STANDALONE_MOCK === 'true';

  return (
    <div className="mm-tab-stage">
      {/* Featured Creator Video */}
      {featured && (
        <>
          <div className="mm-section-heading">
            <h2 className="mm-display mm-section-title">
              <TabCreatorsIcon active={false} />
              <span>{t('creators.featuredHeading')}</span>
            </h2>
            {isMockMode && (
              <span className="mm-badge mm-badge--dark" data-testid="creators-preview-badge">
                {t('creators.previewBadge')}
              </span>
            )}
          </div>

          <GamePanel variant="featured" className="mm-featured-layout">
            <button
              type="button"
              className="mm-video-thumb-btn"
              data-testid="featured-video-thumb"
              aria-label={featured.title}
              onClick={() => openVideo(featured)}
            >
              <GamePicture
                src={featured.thumbnailUrl}
                webpSrc={featured.thumbnailWebpUrl}
                alt={featured.title}
                eager
              />
              <span className="mm-duration-pill">{featured.durationFormatted}</span>
            </button>

            <div className="mm-stack" style={{ gap: 4 }}>
              <button
                type="button"
                className="mm-text-link mm-display"
                style={{ fontSize: 18 }}
                onClick={() => openVideo(featured)}
              >
                {featured.title}
              </button>
              <div className="mm-row mm-between" style={{ gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="mm-channel-link"
                  onClick={() => openChannel(featured)}
                >
                  {featured.creatorName} ↗
                </button>
                <span className="mm-muted" style={{ fontSize: 12 }}>
                  {featured.language} · {formatRelativeTime(featured.publishedAt, locale)} ·{' '}
                  {t('creators.versionPrefix', { version: featured.gameVersion })}
                </span>
              </div>
            </div>
          </GamePanel>
        </>
      )}

      {/* Creator Feed Header + Language Dropdown */}
      <div className="mm-section-heading">
        <h2 className="mm-display mm-section-title">{t('creators.feedHeading')}</h2>

        <div className="mm-lang-dropdown" ref={dropdownRef}>
          <GameButton
            variant="inset"
            size="sm"
            data-testid="creator-language-btn"
            aria-expanded={langMenuOpen}
            onClick={() => setLangMenuOpen((prev) => !prev)}
          >
            <span>{language === 'All' ? t('creators.allLanguages') : language}</span>
            <ChevronIcon direction="down" />
          </GameButton>

          {langMenuOpen && (
            <div className="mm-lang-menu" role="menu">
              {availableLanguages.map((lang) => (
                <GameButton
                  key={lang}
                  variant={lang === language ? 'gold' : 'inset'}
                  size="sm"
                  data-testid={`lang-option-${lang}`}
                  onClick={() => handleLanguageSelect(lang)}
                >
                  {lang === 'All' ? t('creators.allLanguages') : lang}
                  {lang === language ? ' ✓' : ''}
                </GameButton>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Category Filter Ribbon */}
      <div className="mm-category-bar" role="group" aria-label="Video categories">
        {CATEGORIES.map((cat) => (
          <GameButton
            key={cat}
            variant={category === cat ? 'gold' : 'blue'}
            size="sm"
            data-testid={`category-btn-${cat}`}
            onClick={() => handleCategorySelect(cat)}
          >
            {t(`creators.categories.${cat}`)}
          </GameButton>
        ))}
      </div>

      {/* Curated Video List inside clean Cream Feed Card */}
      {videosQuery.isLoading ? (
        <div className="mm-stack">
          <div className="mm-skeleton" style={{ height: 96 }} />
          <div className="mm-skeleton" style={{ height: 96 }} />
        </div>
      ) : videos.length === 0 ? (
        <GamePanel variant="cream">
          <div style={{ textAlign: 'center', display: 'grid', gap: 10, paddingBlock: 10 }}>
            <h3 className="mm-display mm-section-title" style={{ justifyContent: 'center' }}>
              {t('creators.emptyTitle')}
            </h3>
            <p className="mm-muted">{t('creators.emptySubtitle')}</p>
            <GameButton
              variant="gold"
              data-testid="reset-creator-filters"
              onClick={() => {
                setLanguage('All');
                setCategory('All');
                setLimit(3);
              }}
            >
              {t('creators.resetFilters')}
            </GameButton>
          </div>
        </GamePanel>
      ) : (
        <GamePanel variant="cream" className="mm-creator-feed">
          {videos.map((v) => (
            <article key={v.id} className="mm-creator-row" data-testid={`creator-video-${v.id}`}>
              <button
                type="button"
                className="mm-video-thumb-btn"
                aria-label={v.title}
                onClick={() => openVideo(v)}
              >
                <GamePicture src={v.thumbnailUrl} webpSrc={v.thumbnailWebpUrl} alt={v.title} />
                <span className="mm-duration-pill">{v.durationFormatted}</span>
              </button>

              <div className="mm-stack" style={{ gap: 4 }}>
                <button
                  type="button"
                  className="mm-text-link"
                  onClick={() => openVideo(v)}
                >
                  {v.title}
                </button>
                <button
                  type="button"
                  className="mm-channel-link"
                  onClick={() => openChannel(v)}
                >
                  {v.creatorName} ↗
                </button>
                <span className="mm-muted" style={{ fontSize: 12 }}>
                  {v.language} · {formatRelativeTime(v.publishedAt, locale)}
                  <br />
                  {t('creators.versionPrefix', { version: v.gameVersion })}
                </span>
              </div>
            </article>
          ))}
        </GamePanel>
      )}

      {/* Conditional Load More */}
      {hasMore && (
        <GameButton
          variant="blue"
          fullWidth
          data-testid="creators-load-more"
          onClick={() => setLimit((prev) => prev + 3)}
        >
          {t('creators.loadMore')}
        </GameButton>
      )}

      {/* Compact Become a Creator CTA */}
      <GamePanel variant="purple">
        <div className="mm-row mm-between">
          <div className="mm-row mm-grow">
            <TabCreatorsIcon active={false} />
            <div className="mm-stack" style={{ gap: 2 }}>
              <h3 className="mm-display" style={{ fontSize: 16 }}>
                {t('creators.becomeTitle')}
              </h3>
              <span className="mm-muted" style={{ fontSize: 12 }}>
                {t('creators.becomeSubtitle')}
              </span>
            </div>
          </div>
          <GameButton
            variant="gold"
            size="sm"
            onClick={() => {
              if (!links.becomeCreatorUrl) {
                showToast('Creator program application URL not configured.', 'info');
                return;
              }
              unityBridge.openExternal(links.becomeCreatorUrl, 'become_creator');
            }}
          >
            {t('creators.join')}
          </GameButton>
        </div>
      </GamePanel>
    </div>
  );
}
