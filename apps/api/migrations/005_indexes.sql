CREATE INDEX idx_shifts_day ON shifts (restaurant_id, business_date);
CREATE INDEX idx_team_members_restaurant ON team_members (restaurant_id);
CREATE INDEX idx_closing_shares_member ON closing_shares (member_id);
