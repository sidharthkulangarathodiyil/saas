-- Saved-search alerts: where each search got to.
alter table saved_searches add column last_alert_at timestamptz, add column last_event_id bigint not null default 0;

-- Hardening: board data is written only by the worker. The web app may read it, never change it.
revoke insert, update, delete on listings, listing_status_history, feed_listing_events, feed_sync_state, properties, valuations, property_matches from keyline_app;
