/* The globe's route, worked out from design/atlas/places.json. Pure, so
   `npm test` can check that no place is ever left off the tour. */

export interface City { name: string; iso_n3: string; lat: number; lng: number; status: string }
export interface Route { title: string; cities: string[]; zoom: number }
export interface Stop { title: string; zoom: number; center: [number, number]; cities: City[] }

/** Middle of a few nearby points. Averaging on the sphere, so a stop that
    straddles the date line does not end up on the wrong side of the world. */
export function middle(points: { lat: number; lng: number }[]): [number, number] {
	const rad = Math.PI / 180;
	let x = 0, y = 0, z = 0;
	for (const p of points) {
		x += Math.cos(p.lat * rad) * Math.cos(p.lng * rad);
		y += Math.cos(p.lat * rad) * Math.sin(p.lng * rad);
		z += Math.sin(p.lat * rad);
	}
	return [Math.atan2(y, x) / rad, Math.atan2(z, Math.hypot(x, y)) / rad];
}

export function buildTour(cities: City[], tour: Route[]): Stop[] {
	const taught = new Map(cities.filter(c => c.status === 'taught').map(c => [c.name, c]));
	const seen = new Set<string>();
	const stops = tour.map(({ title, cities: names, zoom }) => {
		const here = names.map(name => {
			const city = taught.get(name);
			if (!city) throw new Error(`places.json: the tour stop "${title}" names "${name}", which is not a taught city`);
			if (seen.has(name)) throw new Error(`places.json: "${name}" is on the tour twice`);
			seen.add(name);
			return city;
		});
		return { title, zoom, center: middle(here), cities: here };
	});
	// A new city needs only its own line in `cities`; it gets a stop by itself.
	for (const city of taught.values()) {
		if (!seen.has(city.name)) stops.push({ title: city.name, zoom: 2, center: middle([city]), cities: [city] });
	}
	return stops;
}
