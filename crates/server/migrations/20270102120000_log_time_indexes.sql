-- Logs and alert history are filtered by datetime(time) and datetime(sent_at),
-- which can't use a plain column index. Without these, pruning and the
-- history queries scan the whole table, and get slower as it grows.
CREATE INDEX IF NOT EXISTS logs_time_idx ON Logs(datetime(time));
CREATE INDEX IF NOT EXISTS logs_service_time_idx ON Logs(service_id, datetime(time));
CREATE INDEX IF NOT EXISTS notifications_sent_at_idx ON Notifications(datetime(sent_at));
