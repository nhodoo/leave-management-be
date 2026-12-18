CREATE INDEX requests_history ON leave_requests(user_id,status,start_date DESC,id DESC);
CREATE INDEX requests_pending ON leave_requests(user_id,start_date) WHERE status='pending';
