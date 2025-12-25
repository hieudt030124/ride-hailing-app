# Mobile App Notes

## Call & Chat between Rider and Driver

- Rider can now call driver directly from the `RiderTripTracking` screen using the device dialer (`Linking.openURL('tel:...')`).
- Rider can also open in-app chat with the driver using the `TripChat` screen (press **Nhắn tin** on `RiderTripTracking`).

How to test manually:
1. Start backend and mobile app.
2. Create a pool/ride and have a driver accept it so the `driver` object is present on the trip.
3. Open `RiderTripTracking` for that trip: the **Gọi** button will open the phone dialer; **Nhắn tin** opens the chat screen.

Notes:
- On simulators, dialing may not be available; test on a real device or allow emulator to handle `tel:` links.
- The chat navigation uses `TripChat` and passes `{ user, token, tripId, otherUser: trip.driver, userRole: 'rider' }`.
