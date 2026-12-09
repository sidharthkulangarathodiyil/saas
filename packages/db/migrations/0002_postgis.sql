-- Optional in local dev; required in production for map queries.
create extension if not exists postgis;

alter table properties add column geom geography(point, 4326)
  generated always as (
    case when latitude is not null and longitude is not null
      then st_setsrid(st_makepoint(longitude::float8, latitude::float8), 4326)::geography
    end
  ) stored;
create index properties_geom_idx on properties using gist (geom);
