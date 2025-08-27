// db.js
// Inicializa y provee conexión a una base de datos SQLite simple para empleados.

const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const DB_PATH = path.join(__dirname, 'employees.sqlite');

// Crea la BD y tablas si no existen
function init() {
    const db = new sqlite3.Database(DB_PATH);
    db.serialize(() => {
        db.run('PRAGMA foreign_keys = ON');

        db.run(`
      CREATE TABLE IF NOT EXISTS employees (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        role TEXT NOT NULL,
        salary REAL NOT NULL DEFAULT 0,
        hired_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `);

        db.run(`CREATE INDEX IF NOT EXISTS idx_employees_email ON employees(email);`);
    });

    db.close();
}

// Devuelve una conexión nueva (ciérrala cuando termines)
function dbConnection() {
    return new sqlite3.Database(DB_PATH);
}

module.exports = {
    init,
    dbConnection,
    DB_PATH,
};
