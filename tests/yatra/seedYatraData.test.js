const mongoose = require('mongoose');
const { getNextSevenDates, seedYatraData } = require('../../seeds/seedYatraData');
const Journey = require('../../models/Journey');
const YatraBooking = require('../../models/YatraBooking');
const YatraPackage = require('../../models/YatraPackage');
const User = require('../../models/User');
const Wallet = require('../../models/Wallet');

describe('Yatra test-data seed', () => {
  it('creates seven consecutive India-local dates starting today', () => {
    const dates = getNextSevenDates(new Date('2026-11-03T18:35:00.000Z'));

    expect(dates).toHaveLength(7);
    expect(dates.map(date => date.key)).toEqual([
      '2026-11-04',
      '2026-11-05',
      '2026-11-06',
      '2026-11-07',
      '2026-11-08',
      '2026-11-09',
      '2026-11-10'
    ]);
  });

  it('is repeatable and creates open packages with unpaid sample bookings and journey mirrors', async () => {
    const now = new Date('2026-11-03T18:35:00.000Z');

    await seedYatraData({ now });
    await seedYatraData({ now });

    const packages = await YatraPackage.find({ title: /^QA Demo Yatra/ }).sort({ startDate: 1 });
    const bookings = await YatraBooking.find({ specialRequests: 'QA seed booking; no payment was collected.' });
    const journeys = await Journey.find({ 'deviceInfo.deviceId': /^qa-yatra-seed-/ });
    const customer = await User.findOne({ email: 'yatra-demo-customer@example.test' }).select('+password');
    const wallet = await Wallet.findOne({ userId: customer._id });

    expect(packages).toHaveLength(7);
    expect(bookings).toHaveLength(7);
    expect(journeys).toHaveLength(7);
    expect(wallet.balance).toBe(10000);
    expect(packages.map(yatraPackage => yatraPackage.bookedSeats)).toEqual(Array(7).fill(2));
    expect(packages.every(yatraPackage => yatraPackage.startDate > now)).toBe(true);
    expect(packages.every(yatraPackage => yatraPackage.totalSeats - yatraPackage.bookedSeats === 38)).toBe(true);
    expect(packages.every(yatraPackage => yatraPackage.status === 'active')).toBe(true);
    await expect(customer.comparePassword('yatra-demo-pass')).resolves.toBe(true);
    expect(bookings.every(booking => (
      booking.paymentStatus === 'pending' &&
      booking.passengers.length === 2 &&
      booking.passengers.every(passenger => !passenger.idProofNumber)
    ))).toBe(true);
    expect(mongoose.connection.readyState).toBe(1);
  });
});
