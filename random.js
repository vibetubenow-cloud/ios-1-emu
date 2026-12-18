// Random phone numbers (for Phone) and random names (for Text).
const pick = a => a[Math.floor(Math.random() * a.length)];
const FIRST = ['Alex', 'Jamie', 'Taylor', 'Jordan', 'Morgan', 'Casey', 'Riley', 'Avery', 'Quinn', 'Sam', 'Emma', 'Olivia', 'Liam', 'Noah', 'Mia', 'Ethan', 'Sophia', 'Lucas', 'Chloe', 'Mason', 'Ava', 'Logan', 'Grace', 'Ryan', 'Zoe', 'Daniel', 'Lily', 'Owen', 'Hannah', 'Leo', 'Maya', 'Jack', 'Nora', 'Caleb', 'Ella', 'Henry', 'Ruby', 'Isaac', 'Ivy', 'Max'];
const LAST = ['Smith', 'Johnson', 'Brown', 'Garcia', 'Miller', 'Davis', 'Martinez', 'Lopez', 'Wilson', 'Anderson', 'Thomas', 'Moore', 'Jackson', 'Lee', 'Harris', 'Clark', 'Lewis', 'Walker', 'Young', 'Allen', 'King', 'Wright', 'Scott', 'Green', 'Baker', 'Adams', 'Nelson', 'Hill', 'Campbell', 'Mitchell', 'Carter', 'Roberts', 'Turner', 'Parker', 'Evans', 'Collins', 'Reed', 'Cook', 'Bell', 'Kim'];
const AREAS = ['212', '213', '305', '312', '408', '415', '512', '617', '646', '650', '702', '718', '310', '404', '206', '303', '214', '602', '808', '917'];

export function randomName() { return pick(FIRST) + ' ' + pick(LAST); }
// 10 digits: a real-looking area code, an exchange that doesn't start with 0/1, then 4 digits.
export function randomPhoneNumber() {
  const digit = (min = 0) => String(min + Math.floor(Math.random() * (10 - min)));
  return pick(AREAS) + digit(2) + digit() + digit() + digit() + digit() + digit() + digit();
}
