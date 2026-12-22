// The catalogue: every piece the fleet can draw, by name.

import * as L from './traffic-light.js';
import * as H from './traffic-heavy.js';
import * as R from './traffic-rail.js';
import { jumper, stand } from './traffic-people.js';

export const PIECES = {
  rickshaw: L.rickshaw, 'rickshaw.0': (b, l) => L.rickPassengers(b, l, 0), 'rickshaw.1': (b, l) => L.rickPassengers(b, l, 1), 'rickshaw.2': (b, l) => L.rickPassengers(b, l, 2),
  'pedal.a': (b, l) => L.pedaller(b, l, null, 1), 'pedal.b': (b, l) => L.pedaller(b, l, 'gamcha', 0, { sleeve: 'short', gamchaNeck: true }), 'pedal.c': (b, l) => L.pedaller(b, l, 'cap', 2, { hairTone: 3 }),
  van: L.van, 'van.sacks': (b, l) => L.vanLoad(b, l, 'sacks'), 'van.bananas': (b, l) => L.vanLoad(b, l, 'bananas'), 'van.furniture': (b, l) => L.vanLoad(b, l, 'furniture'), 'van.jute': (b, l) => L.vanLoad(b, l, 'jute'), 'van.people1': (b, l) => L.vanLoad(b, l, 'people1'), 'van.people2': (b, l) => L.vanLoad(b, l, 'people2'),
  bicycle: L.bicycle, 'bicycle.milk': (b, l) => L.bicycleLoad(b, l, 'milk'), 'bicycle.sack': (b, l) => L.bicycleLoad(b, l, 'sack'), 'bicycle.lady': (b, l) => L.bicycleLoad(b, l, 'lady'),
  motorcycle: L.motorcycle, 'motorcycle.1': (b, l) => L.motoRiders(b, l, 1), 'motorcycle.2': (b, l) => L.motoRiders(b, l, 2), 'motorcycle.3': (b, l) => L.motoRiders(b, l, 3),
  easybike: L.easybike, 'easybike.driver': L.easyDriver, 'easybike.0': (b, l) => L.easyPassengers(b, l, 0), 'easybike.1': (b, l) => L.easyPassengers(b, l, 1), 'easybike.2': (b, l) => L.easyPassengers(b, l, 2),
  cng: L.cng, 'cng.driver': L.cngDriver, 'cng.0': (b, l) => L.cngPassengers(b, l, 0), 'cng.1': (b, l) => L.cngPassengers(b, l, 1),
  nosimon: L.nosimon, 'nosimon.driver': L.nosimonDriver, 'nosimon.sacks': (b, l) => L.nosimonLoad(b, l, 'sacks'), 'nosimon.people': (b, l) => L.nosimonLoad(b, l, 'people'),
  truck: H.truck, 'truck.crew': H.truckCrew, 'truck.sand': (b, l) => H.truckLoad(b, l, 'sand'), 'truck.bricks': (b, l) => H.truckLoad(b, l, 'bricks'), 'truck.bamboo': (b, l) => H.truckLoad(b, l, 'bamboo'), 'truck.jute': (b, l) => H.truckLoad(b, l, 'jute'),
  bus: H.bus, 'bus.0': (b, l) => H.busPeople(b, l, 0), 'bus.1': (b, l) => H.busPeople(b, l, 1), 'bus.roof': H.busRoof,
  car: H.car, 'car.people': H.carPeople, microbus: H.microbus, 'microbus.people': H.microPeople, ambulance: H.ambulance, pickup: H.pickup, 'pickup.driver': H.pickupDriver, 'pickup.crates': (b, l) => H.pickupLoad(b, l, 1), 'pickup.men': (b, l) => H.pickupLoad(b, l, 0),
  tractor: H.tractor, 'tractor.driver': H.tractorDriver, trailer: H.trailer, 'trailer.paddy': (b, l) => H.trailerLoad(b, l, 'paddy'), 'trailer.bricks': (b, l) => H.trailerLoad(b, l, 'bricks'),
  'jump.0': (b, l) => jumper(b, l, 0), 'jump.1': (b, l) => jumper(b, l, 1), 'jump.2': (b, l) => jumper(b, l, 2),
  loco: R.loco, coach: R.coach, 'coach.0': (b, l) => R.coachPeople(b, l, 0), 'coach.1': (b, l) => R.coachPeople(b, l, 1), track: R.track, pole: R.pole, wires: R.wires, deck: R.deck,
  barrier: R.barrier, arm: R.arm, crossSign: R.crossSign, warnSign: R.warnSign, hut: R.hut, keeper: R.keeper,
  stand: (b, l) => stand(b, l, 0, 0, 0, { face: 1, look: 0.4 }),
};
