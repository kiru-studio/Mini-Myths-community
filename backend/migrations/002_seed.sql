-- 002_seed.sql: Production-structured initial dataset for local/staging environments

-- Characters (8 Myths + 4 Champions)
INSERT INTO characters (id, slug, name, role, mythology, portrait_base_path, accent_color, tagline, sort_order) VALUES
  ('hercules', 'hercules', 'Hercules', 'Myth', 'Greek', '/assets/char_hercules', '#f2aa24', 'Unstoppable Lion Champion', 10),
  ('agni', 'agni', 'Agni', 'Myth', 'Hindu', '/assets/char_agni', '#e85527', 'Lord of Sacred Flame', 20),
  ('skadi', 'skadi', 'Skadi', 'Myth', 'Norse', '/assets/char_skadi', '#45b6f7', 'Huntress of Winter Peaks', 30),
  ('surtr', 'surtr', 'Surtr', 'Myth', 'Norse', '/assets/char_surtr', '#d94c1a', 'Sovereign of Muspelheim', 40),
  ('ra', 'ra', 'Ra', 'Myth', 'Egyptian', '/assets/char_ra', '#f5b82e', 'Keeper of the Solar Disc', 50),
  ('murugan', 'murugan', 'Murugan', 'Myth', 'Hindu', '/assets/char_murugan', '#24b47e', 'Wielder of the Golden Vel', 60),
  ('hel', 'hel', 'Hel', 'Myth', 'Norse', '/assets/char_hel', '#865cd6', 'Mistress of Twin Realms', 70),
  ('artemis', 'artemis', 'Artemis', 'Myth', 'Greek', '/assets/char_artemis', '#2ea371', 'Silver Arrow of the Moon', 80),
  ('loki', 'loki', 'Loki', 'Champion', 'Norse', '/assets/char_loki', '#37b864', 'Master of Shadow Trickery', 90),
  ('zeus', 'zeus', 'Zeus', 'Champion', 'Greek', '/assets/char_zeus', '#4eb8ff', 'Thunder Sovereign of Olympus', 100),
  ('athena', 'athena', 'Athena', 'Champion', 'Greek', '/assets/char_athena', '#4287f5', 'Tactician of the Aegis', 110),
  ('thor', 'thor', 'Thor', 'Champion', 'Norse', '/assets/char_thor', '#e0632b', 'Stormbreaker of Asgard', 120)
ON CONFLICT (id) DO NOTHING;

-- Announcements (with EN/ES/TA/HI/AR translations)
INSERT INTO announcements (
  id, slug, category, title, summary, body_markdown, hero_image_base, hero_accent,
  pinned, priority, translations, workflow_state, published_at
) VALUES
  (
    '11111111-1111-4111-8111-111111111101',
    'a-new-age-of-myths',
    'season',
    'A NEW AGE OF MYTHS',
    'United Pantheons arrives with seasonal community milestones and balance voting.',
    'Welcome to Season 1 of Mini Myths Community!\n\nRally together in **United Pantheons** to unlock community-wide Gold, Moondust, and Myth Box milestones.\n\nCast your daily **Buff or Nerf** vote every UTC day—your independent feedback guides our balance team while monthly reports are revealed only after each cycle ends.',
    '/assets/banner_age_of_myths',
    '#2f6cc0',
    TRUE,
    300,
    '{
      "es": {
        "title": "UNA NUEVA ERA DE MITOS",
        "summary": "Llegan los Panteones Unidos con hitos de temporada y votación de balance.",
        "bodyMarkdown": "¡Bienvenido a la Temporada 1 de Mini Myths!\n\nCompleta duelos con la comunidad para desbloquear Oro, Polvo Lunar y Cajas Míticas."
      },
      "ta": {
        "title": "தொன்மங்களின் புதிய யுகம்",
        "summary": "புதிய பருவ சவால்கள் மற்றும் தினசரி சமநிலை வாக்கெடுப்புடன் இணைந்திருங்கள்.",
        "bodyMarkdown": "Mini Myths சமூகத்திற்கு வரவேற்கிறோம்! உலகளாவிய மோதல்களில் பங்கேற்று தங்கம் மற்றும் நிலவுத் தூள் வெகுமதிகளைப் பெறுங்கள்."
      },
      "hi": {
        "title": "मिथकों का नया युग",
        "summary": "यूनाइटेड पैंथियंस सीज़न और दैनिक बैलेंस वोटिंग के साथ शुरू।",
        "bodyMarkdown": "Mini Myths कम्युनिटी सीज़न 1 में आपका स्वागत है! सामूहिक ड्यूल पूरे करें और गोल्ड, मूनडस्ट और मिथ बॉक्स अनलॉक करें।"
      },
      "ar": {
        "title": "عصر جديد للأساطير",
        "summary": "موسم البانثيون المتحد يصل مع جوائز مجتمعية وتصويت التوازن اليومي.",
        "bodyMarkdown": "مرحباً بكم في الموسم الأول! تعاونوا في المواجهات الموثقة لفتح مكافآت الذهب وغبار القمر."
      }
    }'::jsonb,
    'published',
    now() - interval '2 days'
  ),
  (
    '11111111-1111-4111-8111-111111111102',
    'balance-voting-rules-and-cadence',
    'balance',
    'DAILY BALANCE VOTING OPEN',
    'Shape the arena meta! Monthly balance breakdowns unlock in the archive after month-end.',
    'Every eligible player can nominate **1 Myth or Champion to Buff** and **1 to Nerf** once each UTC day.\n\nTo keep community opinions fair and uninfluenced, live monthly percentages remain completely hidden until the calendar month concludes and the official report publishes to the **Voting Results Archive**.',
    '/assets/banner_balance_update',
    '#257688',
    FALSE,
    200,
    '{}'::jsonb,
    'published',
    now() - interval '4 days'
  ),
  (
    '11111111-1111-4111-8111-111111111103',
    'season-one-victory-hunt',
    'update',
    'SEASON ONE PATCH NOTES v1.0',
    'Refined duel matchmaking, Victory Hunt weekly schedule, and creator spotlight.',
    'Version 1.0 brings smoother early-game curves for Hercules and Skadi, clearer duel contribution tracking, and curated Creator guides across English, Tamil, Hindi, and Spanish.',
    '/assets/banner_season_one',
    '#6648a3',
    FALSE,
    100,
    '{}'::jsonb,
    'published',
    now() - interval '6 days'
  )
ON CONFLICT (slug) DO NOTHING;

-- Published Historical Monthly Balance Reports (Strictly Completed Past Months)
INSERT INTO balance_monthly_reports (
  id, month_key, month_label, total_unique_voters, participation_tier,
  top_buffs, top_nerfs, developer_summary, workflow_state, published_at
) VALUES
  (
    '22222222-2222-4222-8222-222222222201',
    to_char((date_trunc('month', now() AT TIME ZONE 'UTC') - interval '1 month'), 'YYYY-MM'),
    to_char((date_trunc('month', now() AT TIME ZONE 'UTC') - interval '1 month'), 'FMMonth YYYY'),
    18420,
    'High Participation',
    '[
      {"characterId":"hercules","characterName":"Hercules","role":"Myth","portraitUrl":"/assets/char_hercules.webp","sharePercent":28},
      {"characterId":"agni","characterName":"Agni","role":"Myth","portraitUrl":"/assets/char_agni.webp","sharePercent":21},
      {"characterId":"skadi","characterName":"Skadi","role":"Myth","portraitUrl":"/assets/char_skadi.webp","sharePercent":15}
    ]'::jsonb,
    '[
      {"characterId":"loki","characterName":"Loki","role":"Champion","portraitUrl":"/assets/char_loki.webp","sharePercent":31},
      {"characterId":"artemis","characterName":"Artemis","role":"Myth","portraitUrl":"/assets/char_artemis.webp","sharePercent":22},
      {"characterId":"surtr","characterName":"Surtr","role":"Myth","portraitUrl":"/assets/char_surtr.webp","sharePercent":14}
    ]'::jsonb,
    'Players highlighted Loki shadow burst pressure in higher leagues while requesting early-round durability for Hercules.',
    'published',
    date_trunc('month', now() AT TIME ZONE 'UTC') + interval '2 hours'
  ),
  (
    '22222222-2222-4222-8222-222222222202',
    to_char((date_trunc('month', now() AT TIME ZONE 'UTC') - interval '2 months'), 'YYYY-MM'),
    to_char((date_trunc('month', now() AT TIME ZONE 'UTC') - interval '2 months'), 'FMMonth YYYY'),
    14910,
    'Standard Participation',
    '[
      {"characterId":"ra","characterName":"Ra","role":"Myth","portraitUrl":"/assets/char_ra.webp","sharePercent":26},
      {"characterId":"murugan","characterName":"Murugan","role":"Myth","portraitUrl":"/assets/char_murugan.webp","sharePercent":19},
      {"characterId":"hel","characterName":"Hel","role":"Myth","portraitUrl":"/assets/char_hel.webp","sharePercent":14}
    ]'::jsonb,
    '[
      {"characterId":"loki","characterName":"Loki","role":"Champion","portraitUrl":"/assets/char_loki.webp","sharePercent":29},
      {"characterId":"surtr","characterName":"Surtr","role":"Myth","portraitUrl":"/assets/char_surtr.webp","sharePercent":20},
      {"characterId":"zeus","characterName":"Zeus","role":"Champion","portraitUrl":"/assets/char_zeus.webp","sharePercent":13}
    ]'::jsonb,
    'Baseline launch telemetry review across Myth and Champion pairings.',
    'published',
    date_trunc('month', now() AT TIME ZONE 'UTC') - interval '1 month' + interval '2 hours'
  )
ON CONFLICT (month_key) DO NOTHING;

-- Active Community Poll & Archived Poll
INSERT INTO polls (id, question, description, workflow_state, starts_at, closes_at) VALUES
  (
    '33333333-3333-4333-8333-333333333301',
    'Which mythology should we explore next?',
    'Help guide upcoming season theming and Myth concepts.',
    'published',
    now() - interval '2 days',
    now() + interval '12 days'
  ),
  (
    '33333333-3333-4333-8333-333333333302',
    'Favorite weekend duel modifier?',
    'Closed preseason vote.',
    'archived',
    now() - interval '40 days',
    now() - interval '15 days'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO poll_options (id, poll_id, label, sort_order) VALUES
  ('opt_greek', '33333333-3333-4333-8333-333333333301', 'Greek', 1),
  ('opt_norse', '33333333-3333-4333-8333-333333333301', 'Norse', 2),
  ('opt_hindu', '33333333-3333-4333-8333-333333333301', 'Hindu', 3),
  ('opt_egyptian', '33333333-3333-4333-8333-333333333301', 'Egyptian', 4),
  ('opt_arch_1', '33333333-3333-4333-8333-333333333302', 'Double Elixir', 1),
  ('opt_arch_2', '33333333-3333-4333-8333-333333333302', 'Random Champion Draft', 2),
  ('opt_arch_3', '33333333-3333-4333-8333-333333333302', 'Sudden Death Arena', 3)
ON CONFLICT (id) DO NOTHING;

-- Curated Creator Videos
INSERT INTO creator_videos (
  id, title, creator_name, creator_channel_url, video_url, thumbnail_base,
  duration_seconds, language, category, game_version, is_featured, sort_order, workflow_state, published_at
) VALUES
  (
    '44444444-4444-4444-8444-444444444401',
    'The Ultimate Mini Myths Guide',
    'Mythic Forge',
    'https://www.youtube.com/@MiniMythsOfficial',
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    '/assets/creator_featured_guide',
    860,
    'English',
    'Guides',
    '1.0',
    TRUE,
    10,
    'published',
    now() - interval '1 day'
  ),
  (
    '44444444-4444-4444-8444-444444444402',
    'Best Beginner Decks',
    'AstraPlays',
    'https://www.youtube.com/@MiniMythsOfficial',
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    '/assets/creator_beginner_decks',
    760,
    'English',
    'Guides',
    '1.0',
    FALSE,
    20,
    'published',
    now() - interval '2 days'
  ),
  (
    '44444444-4444-4444-8444-444444444403',
    'Road to the Top League',
    'Kaveri Arena',
    'https://www.youtube.com/@MiniMythsOfficial',
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    '/assets/creator_top_league',
    585,
    'Tamil',
    'Gameplay',
    '1.0',
    FALSE,
    30,
    'published',
    now() - interval '3 days'
  ),
  (
    '44444444-4444-4444-8444-444444444404',
    'Insane Comebacks',
    'Surya Tactix',
    'https://www.youtube.com/@MiniMythsOfficial',
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    '/assets/creator_comebacks',
    310,
    'Hindi',
    'Highlights',
    '1.0',
    FALSE,
    40,
    'published',
    now() - interval '4 days'
  ),
  (
    '44444444-4444-4444-8444-444444444405',
    'Master Your Champions',
    'Valhalla Vault',
    'https://www.youtube.com/@MiniMythsOfficial',
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    '/assets/creator_champions',
    500,
    'English',
    'Guides',
    '1.0',
    FALSE,
    50,
    'published',
    now() - interval '5 days'
  ),
  (
    '44444444-4444-4444-8444-444444444406',
    'Estrategias de Panteón',
    'MitoLatino',
    'https://www.youtube.com/@MiniMythsOfficial',
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    '/assets/creator_beginner_decks',
    615,
    'Spanish',
    'Gameplay',
    '1.0',
    FALSE,
    60,
    'published',
    now() - interval '6 days'
  )
ON CONFLICT (id) DO NOTHING;

-- Seasonal Community Event
INSERT INTO seasonal_events (
  id, season_code, season_name, title, description, objective_label, banner_base,
  starts_at, ends_at, claim_grace_ends_at, target_count, minimum_contribution, global_progress, workflow_state
) VALUES (
  '55555555-5555-4555-8555-555555555501',
  'S1',
  'Season 1',
  'UNITED PANTHEONS',
  'Complete 50,000 duels together!',
  'Verified Duels',
  '/assets/banner_united_pantheons',
  now() - interval '7 days',
  now() + interval '21 days',
  now() + interval '25 days',
  50000,
  5,
  38420,
  'published'
) ON CONFLICT (season_code) DO NOTHING;

INSERT INTO event_milestones (
  id, event_id, title, reward_type, reward_amount, icon_base, target_count, is_bonus, sort_order
) VALUES
  ('s1_gold_500', '55555555-5555-4555-8555-555555555501', '500 Gold', 'gold', 500, '/assets/reward_gold', 15000, FALSE, 1),
  ('s1_moondust_100', '55555555-5555-4555-8555-555555555501', '100 Moondust', 'moondust', 100, '/assets/reward_moondust', 30000, FALSE, 2),
  ('s1_myth_box', '55555555-5555-4555-8555-555555555501', 'Myth Box', 'myth_box', 1, '/assets/reward_myth_box', 50000, FALSE, 3),
  ('s1_bonus_box', '55555555-5555-4555-8555-555555555501', 'Bonus Myth Box', 'myth_box', 1, '/assets/reward_myth_box', 65000, TRUE, 4)
ON CONFLICT (id) DO NOTHING;

-- Weekly Event Calendar (Schedule & info only; gameplay remains in Unity Home)
INSERT INTO weekly_events (
  id, season_code, week_number, title, description, icon_key, icon_base, starts_at, ends_at, home_screen_key, workflow_state
) VALUES
  (
    '66666666-6666-4666-8666-666666666601',
    'S1', 1, 'Crown Collection',
    'Collect crowns across ranked and casual duels to climb weekly tiers on Home.',
    'crown', '/assets/icon_crown',
    now() - interval '10 days', now() - interval '3 days', 'weekly_crown_collection', 'published'
  ),
  (
    '66666666-6666-4666-8666-666666666602',
    'S1', 2, 'Victory Hunt',
    'Win eligible arena duels during Victory Hunt to progress your personal track on Home.',
    'trophy', '/assets/icon_trophy',
    now() - interval '3 days', now() + interval '4 days', 'weekly_victory_hunt', 'published'
  ),
  (
    '66666666-6666-4666-8666-666666666603',
    'S1', 3, 'Battle Marathon',
    'Deploy diverse Myth synergies across consecutive matches in Week 3.',
    'swords', '/assets/icon_swords',
    now() + interval '4 days', now() + interval '11 days', 'weekly_battle_marathon', 'published'
  ),
  (
    '66666666-6666-4666-8666-666666666604',
    'S1', 4, 'Champion''s Trial',
    'Put your flagship Champions to the test in the Season 1 finale.',
    'flame', '/assets/icon_flame',
    now() + interval '11 days', now() + interval '18 days', 'weekly_champions_trial', 'published'
  )
ON CONFLICT (id) DO NOTHING;

-- Initial Redeem Code (dev/staging verification; managed via LiveOps in prod)
INSERT INTO redeem_codes (code, reward_type, reward_amount, reward_label, max_redemptions, expires_at, active) VALUES
  ('MYTHS2026', 'gold', 250, '250 Gold', 100000, now() + interval '90 days', TRUE)
ON CONFLICT (code) DO NOTHING;

-- Community Remote Config & Feature Flags
INSERT INTO community_config (key, value) VALUES
  ('feature_flags', '{
    "balanceVotingEnabled": true,
    "pollsEnabled": true,
    "creatorsEnabled": true,
    "seasonalEventEnabled": true,
    "redeemCodesEnabled": true,
    "bugReportsEnabled": true
  }'::jsonb),
  ('links', '{
    "discordUrl": "https://discord.gg/minimyths",
    "youtubeUrl": "https://www.youtube.com/@MiniMythsOfficial",
    "redditUrl": "https://www.reddit.com/r/MiniMyths",
    "becomeCreatorUrl": "https://creators.minimyths.example.com/apply"
  }'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- Seed default local demo player & verified duels for staging/dev test flow
INSERT INTO players (id, external_player_id, player_tag, display_name, avatar_character_id, locale) VALUES
  ('77777777-7777-4777-8777-777777777701', 'player_demo_001', '#MYTH001', 'AegisHero', 'hercules', 'en')
ON CONFLICT (external_player_id) DO NOTHING;

INSERT INTO player_event_contributions (event_id, player_id, total_contribution, last_verified_match_at) VALUES
  ('55555555-5555-4555-8555-555555555501', '77777777-7777-4777-8777-777777777701', 24, now() - interval '1 hour')
ON CONFLICT (event_id, player_id) DO NOTHING;

INSERT INTO milestone_claims (
  event_id, milestone_id, player_id, idempotency_key, status, receipt_id, reward_type, reward_amount, claimed_at, reconciled_at
) VALUES (
  '55555555-5555-4555-8555-555555555501',
  's1_gold_500',
  '77777777-7777-4777-8777-777777777701',
  'seed-claim-gold-500',
  'claimed',
  'rcpt_seed_s1_gold_500',
  'gold',
  500,
  now() - interval '12 hours',
  now() - interval '12 hours'
) ON CONFLICT (event_id, milestone_id, player_id) DO NOTHING;
