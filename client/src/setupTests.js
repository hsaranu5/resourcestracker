// jest-dom adds custom jest matchers for asserting on DOM nodes.
// allows you to do things like:
// expect(element).toHaveTextContent(/react/i)
// learn more: https://github.com/testing-library/jest-dom
import '@testing-library/jest-dom';

// Some tests render the whole app with the live list (267 cards, and as many
// map popups). Each takes one to four seconds alone, more when every suite
// runs at once on a busy machine, so the default five seconds is too tight.
jest.setTimeout(30000);
