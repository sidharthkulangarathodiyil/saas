-- Where each background job got to (feed events already turned into client alerts, etc.).
create table job_cursors (
  job text primary key,
  position bigint not null default 0,
  updated_at timestamptz not null default now()
);

-- Find a client's home among new listings by postal code + street number + unit.
create index properties_postal_idx on properties (postal_code, split_part(address_line, ' ', 1), coalesce(unit, ''));
