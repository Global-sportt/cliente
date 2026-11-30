import { selectEstablishment, useVenueData } from '../../dashboard/useVenueData';

export function VenueSwitch() {
  const { venues, establishmentId } = useVenueData();
  if (venues.length < 2 || !establishmentId) return null;

  return (
    <label className="dash-venue-switch">
      Sede
      <select
        value={establishmentId}
        onChange={(event) => selectEstablishment(event.target.value)}
      >
        {venues.map((venue) => (
          <option key={venue.id} value={venue.id}>
            {venue.name}
          </option>
        ))}
      </select>
    </label>
  );
}
