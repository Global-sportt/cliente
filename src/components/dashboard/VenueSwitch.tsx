import { selectEstablishment } from '../../dashboard/activeVenue';
import { useVenueContext } from '../../dashboard/useVenueContext';

export function VenueSwitch() {
  const { venues, establishmentId } = useVenueContext();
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
