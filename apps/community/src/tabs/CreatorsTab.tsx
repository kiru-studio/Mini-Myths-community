import type { CreatorCategory, CreatorVideo, SocialLinks } from '@minimyths/contracts';
import { formatRelativeTime, isRtlLocale, useTranslation } from '@minimyths/localization';
import { GameButton, GameModal, GamePanel, GamePicture, TabCreatorsIcon } from '@minimyths/ui';
import { unityBridge } from '@minimyths/unity-bridge';
import { useEffect, useState } from 'react';
import { EnvironmentDivider } from '../components/EnvironmentDivider.js';
import { PhysicalCarousel } from '../components/PhysicalCarousel.js';
import { communityHooks, useToast } from '../context/CommunityContext.js';

export interface CreatorsTabProps {
  locale: string;
  links: SocialLinks;
  reducedMotion?: boolean;
}

const CATEGORIES: CreatorCategory[] = ['All', 'Guides', 'Gameplay', 'Highlights'];

export function CreatorsTab({ locale, links, reducedMotion = false }: CreatorsTabProps) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const rtl = isRtlLocale(locale);

  const [category, setCategory] = useState<CreatorCategory>('All');
  const [limit, setLimit] = useState<number>(3);
  const [featuredIndex, setFeaturedIndex] = useState(0);
  const [programModalOpen, setProgramModalOpen] = useState(false);

  const featuredQuery = communityHooks.useFeaturedCreatorQuery(locale);
  const videosQuery = communityHooks.useCreatorVideosQuery(locale, category, limit);
  const markReadMutation = communityHooks.useMarkNotificationReadMutation();
  const analyticsMutation = communityHooks.useAnalyticsEventMutation();

  useEffect(() => {
    setLimit(3);
  }, [locale]);

  const openVideo = (video: CreatorVideo) => {
    markReadMutation.mutate({ targetType: 'creator_video', targetId: video.id });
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

  const handleCategorySelect = (cat: CreatorCategory) => {
    setCategory(cat);
    setLimit(3);
    analyticsMutation.mutate({
      eventName: 'creator_filter_changed',
      tab: 'creators',
      metadata: { locale, category: cat },
    });
  };

  const featuredList = (() => {
    const list = featuredQuery.data?.featuredList;
    if (list && list.length > 0) return list;
    return featuredQuery.data?.featured ? [featuredQuery.data.featured] : [];
  })();

  const videos = videosQuery.data?.items ?? [];
  const hasMore = Boolean(videosQuery.data?.nextCursor);
  const isMockMode = import.meta.env.VITE_STANDALONE_MOCK === 'true';

  const handleJoinCreators = () => {
    const url = links.becomeCreatorUrl;
    if (!url || url.startsWith('#') || url.includes('example.com')) {
      setProgramModalOpen(true);
      return;
    }
    try {
      unityBridge.openExternal(url, 'become_creator');
    } catch {
      setProgramModalOpen(true);
    }
  };

  return (
    <div className="mm-tab-stage mm-env-stage--agora">
      {/* Creator's Agora Dimensional Divider */}
      <EnvironmentDivider
        env="creators"
        kicker={t('environments.creators')}
        title={t('tabs.creators')}
        crestSrc="/assets/crest_agora.png"
        crestWebp="/assets/crest_agora.webp"
        crestAvif="/assets/crest_agora.avif"
      />

      {/* Featured Creator Video(s) with True Physical Slide Track */}
      {featuredList.length > 0 && (
        <div className="mm-stack mm-reveal-block" style={{ gap: 8 }}>
          <div className="mm-section-heading">
            <h3 className="mm-display mm-section-title">
              <TabCreatorsIcon active={false} />
              <span>{t('creators.featuredHeading')}</span>
            </h3>
            {isMockMode && (
              <span className="mm-badge mm-badge--dark" data-testid="creators-preview-badge">
                {t('creators.previewBadge')}
              </span>
            )}
          </div>

          <GamePanel variant="featured" className="mm-featured-layout">
            <PhysicalCarousel
              items={featuredList}
              activeIndex={featuredIndex}
              onIndexChange={setFeaturedIndex}
              getKey={(item) => item.id}
              getLabel={(item) => item.title}
              rtl={rtl}
              reducedMotion={reducedMotion}
              prevLabel={t('news.prevSlide')}
              nextLabel={t('news.nextSlide')}
              ariaLabel="Featured creator videos"
              peekPx={0}
              showArrows={featuredList.length > 1}
              renderSlide={(item, idx) => (
                <div className="mm-featured-slide">
                  <button
                    type="button"
                    className="mm-video-thumb-btn"
                    data-testid={idx === 0 ? 'featured-video-thumb' : `featured-video-thumb-${item.id}`}
                    aria-label={item.title}
                    onClick={() => openVideo(item)}
                  >
                    <GamePicture
                      src={item.thumbnailUrl}
                      webpSrc={item.thumbnailWebpUrl}
                      alt={item.title}
                    />
                    <span className="mm-play-badge" aria-hidden="true">
                      ▶
                    </span>
                    <span className="mm-duration-pill">{item.durationFormatted}</span>
                  </button>

                  <div className="mm-stack" style={{ gap: 4, paddingTop: 6 }}>
                    <button
                      type="button"
                      className="mm-featured-title"
                      onClick={() => openVideo(item)}
                    >
                      {item.title}
                    </button>
                    <div className="mm-row mm-between" style={{ gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="mm-channel-link"
                        onClick={() => openChannel(item)}
                      >
                        {item.creatorName} ↗
                      </button>
                      <span className="mm-muted" style={{ fontSize: 12 }}>
                        {item.language} · {formatRelativeTime(item.publishedAt, locale)} ·{' '}
                        {t('creators.versionPrefix', { version: item.gameVersion })}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            />
          </GamePanel>
        </div>
      )}

      {/* Creator Feed Header */}
      <div className="mm-section-heading mm-reveal-block">
        <h3 className="mm-display mm-section-title">{t('creators.feedHeading')}</h3>
      </div>

      {/* Category Filter Ribbon */}
      <div className="mm-category-bar mm-reveal-block" role="group" aria-label="Video categories">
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
      ) : videosQuery.isError && videos.length === 0 ? (
        <GamePanel variant="cream">
          <div className="mm-stack" style={{ textAlign: 'center', paddingBlock: 8 }}>
            <h3 className="mm-display mm-section-title" style={{ justifyContent: 'center' }}>
              {t('common.errorTitle')}
            </h3>
            <GameButton variant="gold" size="sm" onClick={() => void videosQuery.refetch()}>
              {t('common.errorRetry')}
            </GameButton>
          </div>
        </GamePanel>
      ) : videos.length === 0 ? (
        <GamePanel variant="cream">
          <div style={{ textAlign: 'center', display: 'grid', gap: 10, paddingBlock: 10 }}>
            <h3 className="mm-display mm-section-title" style={{ justifyContent: 'center' }}>
              {t('creators.emptyTitle')}
            </h3>
            <p className="mm-muted">{t('creators.emptySubtitle')}</p>
            <GameButton
              variant="gold"
              size="sm"
              data-testid="reset-creator-filters"
              onClick={() => {
                setCategory('All');
                setLimit(3);
              }}
            >
              {t('creators.resetFilters')}
            </GameButton>
          </div>
        </GamePanel>
      ) : (
        <GamePanel variant="cream" className="mm-creator-feed mm-reveal-block">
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

              <div className="mm-stack" style={{ gap: 3, minWidth: 0 }}>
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
                <span className="mm-muted mm-creator-meta">
                  {v.language} · {formatRelativeTime(v.publishedAt, locale)} ·{' '}
                  {t('creators.versionPrefix', { version: v.gameVersion })}
                </span>
              </div>
            </article>
          ))}
        </GamePanel>
      )}

      {/* Conditional Compact Load More */}
      {hasMore && (
        <div className="mm-load-more-wrap">
          <GameButton
            variant="inset"
            size="sm"
            data-testid="creators-load-more"
            onClick={() => setLimit((prev) => prev + 3)}
          >
            {t('creators.loadMore')}
          </GameButton>
        </div>
      )}

      {/* Compact Become a Creator CTA */}
      <GamePanel variant="purple" className="mm-creator-cta mm-reveal-block">
        <div className="mm-row mm-between" style={{ gap: 10 }}>
          <div className="mm-row mm-grow" style={{ gap: 9 }}>
            <TabCreatorsIcon active={false} />
            <div className="mm-stack" style={{ gap: 1 }}>
              <h3
                className="mm-display"
                style={{
                  fontSize: 15,
                  WebkitTextStroke: '1.5px #35167a',
                  textShadow: '0 1.5px 0 #35167a',
                }}
              >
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
            data-testid="become-creator-btn"
            onClick={handleJoinCreators}
          >
            {t('creators.join')}
          </GameButton>
        </div>
      </GamePanel>

      {/* Compact Modal: Become a Creator Program */}
      <GameModal
        open={programModalOpen}
        title={t('creators.programTitle')}
        closeLabel={t('common.close')}
        onClose={() => setProgramModalOpen(false)}
      >
        <p style={{ lineHeight: 1.5, fontSize: 14, color: 'var(--mm-cream-ink)', fontWeight: 700 }}>
          {t('creators.programBody')}
        </p>
        <GameButton variant="gold" fullWidth onClick={() => setProgramModalOpen(false)}>
          {t('common.continue')}
        </GameButton>
      </GameModal>
    </div>
  );
}
