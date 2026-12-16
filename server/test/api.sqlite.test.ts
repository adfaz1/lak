// The same API tests on the SQLite engine the free preview host runs.
process.env.LAK_TEST_DB = 'sqlite';
await import('./api.test');
export {};
