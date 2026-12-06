const mongoose = require('mongoose');
require('dotenv').config();

const User = require('../models/User');
const Bus = require('../models/Bus');
const Route = require('../models/Route');
const Journey = require('../models/Journey');
const Segment = require('../models/Segment');
const YatraPackage = require('../models/YatraPackage');
const YatraBooking = require('../models/YatraBooking');
const Wallet = require('../models/Wallet');

const INDIA_TIME_ZONE = 'Asia/Kolkata';
const SAMPLE_PASSWORD = 'yatra-demo-pass';
const SAMPLE_OWNER = {
  email: 'yatra-demo-owner@example.test',
  phone: '910000000101',
  name: 'Yatra Demo Organizer',
  role: 'owner'
};
const SAMPLE_CUSTOMER = {
  email: 'yatra-demo-customer@example.test',
  phone: '910000000102',
  name: 'Yatra Demo Customer',
  role: 'customer'
};
const DESTINATIONS = [
  { city: 'Ujjain', title: 'Mahakaleshwar Darshan', category: 'religious' },
  { city: 'Omkareshwar', title: 'Omkareshwar Jyotirlinga', category: 'religious' },
  { city: 'Maheshwar', title: 'Maheshwar Heritage', category: 'heritage' },
  { city: 'Mandu', title: 'Mandu Heritage Trail', category: 'heritage' },
  { city: 'Bhopal', title: 'Bhopal and Sanchi', category: 'leisure' },
  { city: 'Pachmarhi', title: 'Pachmarhi Nature Tour', category: 'adventure' },
  { city: 'Indore', title: 'Indore City and Temple Tour', category: 'leisure' }
];
const SAMPLE_PASSENGERS = [
  { name: 'Demo Yatri One', age: 30, gender: 'male' },
  { name: 'Demo Yatri Two', age: 28, gender: 'female' }
];

function getIndiaDateParts(date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: INDIA_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));

  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day)
  };
}

function formatDateKey({ year, month, day }) {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function getNextSevenDates(now = new Date()) {
  const today = getIndiaDateParts(now);

  return Array.from({ length: 7 }, (_, offset) => {
    const date = new Date(Date.UTC(today.year, today.month - 1, today.day + offset));
    const parts = {
      year: date.getUTCFullYear(),
      month: date.getUTCMonth() + 1,
      day: date.getUTCDate()
    };

    return { ...parts, key: formatDateKey(parts) };
  });
}

function getDepartureDate(dateParts, now, existingStartDate) {
  if (existingStartDate && existingStartDate > now) return existingStartDate;

  const plannedDeparture = new Date(Date.UTC(
    dateParts.year,
    dateParts.month - 1,
    dateParts.day,
    3,
    30
  ));

  return plannedDeparture > now
    ? plannedDeparture
    : new Date(now.getTime() + 60 * 60 * 1000);
}

function formatIndiaTime(date) {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: INDIA_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  }).format(date);
}

async function ensureTestUser(userDetails) {
  let user = await User.findOne({ email: userDetails.email }).select('+password');

  if (user && user.role !== userDetails.role) {
    throw new Error(`The reserved test email ${userDetails.email} belongs to a non-test role.`);
  }

  if (!user) {
    user = new User(userDetails);
  }

  user.name = userDetails.name;
  user.phone = userDetails.phone;
  user.role = userDetails.role;
  user.isActive = true;
  user.isVerified = true;
  user.password = SAMPLE_PASSWORD;
  await user.save();

  return user;
}

async function ensureTestBus(ownerId) {
  const chassisNumber = 'QADEMOYATRA000001';
  let bus = await Bus.findOne({ chassisNumber });

  if (bus && bus.ownerId.toString() !== ownerId.toString()) {
    throw new Error(`The reserved test bus ${chassisNumber} belongs to another owner.`);
  }

  if (!bus) {
    bus = new Bus({
      ownerId,
      chassisNumber,
      registrationNumber: 'DL09YATRA001',
      busNumber: 'DL09YATRA001',
      busName: 'Yatra QA Demo Bus',
      busType: 'AC Sleeper',
      totalSeats: 40,
      amenities: ['WiFi', 'Charging Point', 'Blanket', 'Water Bottle'],
      isActive: true
    });
    await bus.save();
  }

  return bus;
}

async function ensureTestRoute(ownerId, busId) {
  const routeName = 'QA Yatra Seed Route';
  let route = await Route.findOne({ ownerId, busId, routeName });

  if (!route) {
    route = await Route.create({
      ownerId,
      busId,
      routeName,
      stops: [
        {
          name: 'Indore',
          coordinates: { latitude: 22.7196, longitude: 75.8577 },
          sequence: 1,
          departureTime: '06:00'
        },
        {
          name: 'Yatra Destination',
          coordinates: { latitude: 23.1765, longitude: 75.7885 },
          sequence: 2,
          arrivalTime: '10:00'
        }
      ],
      totalDistance: 200,
      estimatedDuration: 240,
      basePrice: 1000,
      days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
      isActive: true
    });
  }

  return route;
}

async function ensureTestWallet(customerId) {
  let wallet = await Wallet.findOne({ userId: customerId });

  if (!wallet) {
    wallet = await Wallet.create({
      userId: customerId,
      balance: 10000,
      currency: 'INR',
      metadata: { seededFor: 'qa-yatra-booking-tests' }
    });
  }

  return wallet;
}

async function ensureJourneyMirror({ booking, dateKey, customer, route, bus, yatraPackage }) {
  const deviceId = `qa-yatra-seed-${dateKey}`;
  let journey = await Journey.findOne({
    customerId: customer._id,
    'deviceInfo.deviceId': deviceId
  });

  if (!journey) {
    journey = await Journey.create({
      customerId: customer._id,
      totalAmount: booking.totalAmount,
      status: 'confirmed',
      paymentStatus: 'pending',
      bookingDate: new Date(),
      bookingType: 'yatra',
      isYatra: true,
      deviceInfo: { deviceId }
    });
  }

  let segment = await Segment.findOne({ journeyId: journey._id });
  if (!segment) {
    segment = await Segment.create({
      journeyId: journey._id,
      routeId: route._id,
      busId: bus._id,
      customerId: customer._id,
      fromStop: { name: yatraPackage.departurePoint.city },
      toStop: { name: yatraPackage.destinationCity },
      seatNumber: `QA-${dateKey.replace(/-/g, '')}`,
      passengerDetails: SAMPLE_PASSENGERS[0],
      travelDate: yatraPackage.startDate,
      departureTime: yatraPackage.departurePoint.time,
      price: booking.totalAmount,
      totalAmount: booking.totalAmount,
      status: 'confirmed',
      paymentStatus: 'pending',
      requiresManualApproval: false,
      approvalStatus: 'auto_approved'
    });
  } else if (
    segment.travelDate.getTime() !== yatraPackage.startDate.getTime() ||
    segment.departureTime !== yatraPackage.departurePoint.time
  ) {
    await Segment.updateOne(
      { _id: segment._id },
      {
        $set: {
          travelDate: yatraPackage.startDate,
          departureTime: yatraPackage.departurePoint.time
        }
      }
    );
  }

  if (!journey.segments.some(segmentId => segmentId.toString() === segment._id.toString())) {
    journey.segments.push(segment._id);
    await journey.save();
  }
}

async function seedYatraData({ now = new Date() } = {}) {
  if (mongoose.connection.readyState !== 1) {
    throw new Error('Connect to a staging/test MongoDB database before seeding Yatra data.');
  }

  const owner = await ensureTestUser(SAMPLE_OWNER);
  const customer = await ensureTestUser(SAMPLE_CUSTOMER);
  await ensureTestWallet(customer._id);
  const bus = await ensureTestBus(owner._id);
  const route = await ensureTestRoute(owner._id, bus._id);
  const seededPackages = [];

  for (const [index, dateParts] of getNextSevenDates(now).entries()) {
    const destination = DESTINATIONS[index];
    const title = `QA Demo Yatra - ${destination.title} - ${dateParts.key}`;
    let yatraPackage = await YatraPackage.findOne({ ownerId: owner._id, title });
    const startDate = getDepartureDate(dateParts, now, yatraPackage?.startDate);

    if (!yatraPackage) {
      yatraPackage = new YatraPackage({
        ownerId: owner._id,
        busId: bus._id,
        title,
        startDate,
        bookedSeats: 0,
        totalRevenue: 0
      });
    }

    yatraPackage.busId = bus._id;
    yatraPackage.title = title;
    yatraPackage.description = `QA-only sample two-day Yatra from Indore to ${destination.city}.`;
    yatraPackage.category = destination.category;
    yatraPackage.highlights = ['Demo itinerary', 'Test booking data', 'Seats available'];
    yatraPackage.startDate = startDate;
    yatraPackage.endDate = new Date(startDate.getTime() + 24 * 60 * 60 * 1000);
    yatraPackage.departurePoint = {
      city: 'Indore',
      address: 'Demo Bus Stand, Indore',
      landmark: 'QA pickup point',
      time: formatIndiaTime(startDate)
    };
    yatraPackage.destinationCity = destination.city;
    yatraPackage.itinerary = [{
      day: 1,
      title: `Travel and visit ${destination.city}`,
      description: 'Sample itinerary for booking-flow testing.',
      stops: ['Indore', destination.city],
      highlights: ['Demo stop']
    }];
    yatraPackage.inclusions = ['Demo bus transport'];
    yatraPackage.exclusions = ['Personal expenses'];
    yatraPackage.pricePerPerson = 1000 + index * 100;
    yatraPackage.totalSeats = 40;
    yatraPackage.status = 'active';
    await yatraPackage.save();

    const idempotencyKey = `qa-yatra-seed-${dateParts.key}`;
    let booking = await YatraBooking.findOne({
      packageId: yatraPackage._id,
      customerId: customer._id,
      idempotencyKey
    });

    if (!booking) {
      booking = await YatraBooking.create({
        packageId: yatraPackage._id,
        customerId: customer._id,
        passengers: SAMPLE_PASSENGERS,
        seatsBooked: SAMPLE_PASSENGERS.length,
        pricePerPerson: yatraPackage.pricePerPerson,
        totalAmount: yatraPackage.pricePerPerson * SAMPLE_PASSENGERS.length,
        mealPreference: 'veg',
        specialRequests: 'QA seed booking; no payment was collected.',
        status: 'confirmed',
        paymentStatus: 'pending',
        boardingOtp: '000000',
        idempotencyKey
      });

      yatraPackage.bookedSeats += SAMPLE_PASSENGERS.length;
      await yatraPackage.save();
    }

    await ensureJourneyMirror({ booking, dateKey: dateParts.key, customer, route, bus, yatraPackage });
    seededPackages.push(yatraPackage);
  }

  return { owner, customer, packages: seededPackages };
}

async function main() {
  const mongoUri = process.env.STAGING_MONGODB_URI;

  if (!mongoUri) {
    throw new Error('STAGING_MONGODB_URI is required; the general MONGODB_URI is never used for seeding.');
  }

  await mongoose.connect(mongoUri);
  const databaseName = mongoose.connection.name;

  if (!/(staging|stage|qa|test)/i.test(databaseName)) {
    throw new Error(`Refusing to seed database "${databaseName}". Use a staging/QA/test database name.`);
  }

  const { customer, packages } = await seedYatraData();
  console.log(`Seeded ${packages.length} QA Yatras with sample bookings in "${databaseName}".`);
  console.log(`Sample customer: ${customer.email} / ${SAMPLE_PASSWORD}`);
}

if (require.main === module) {
  main()
    .catch(error => {
      console.error('Yatra test-data seed failed:', error.message);
      process.exitCode = 1;
    })
    .finally(async () => {
      if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
      }
    });
}

module.exports = { getNextSevenDates, seedYatraData };
