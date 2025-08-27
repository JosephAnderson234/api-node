// server.js
// Mini backend con Express que usa la BD SQLite inicializada en db.js.
// Inspirado en el patrón del ejemplo Flask: conexión por request y respuestas JSON.

const express = require('express');
const { init, dbConnection } = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

init(); // Asegura que la base de datos y tablas existan al iniciar

app.use(express.json());

// Helpers basados en Promesas para sqlite3
function run(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function (err) {
            if (err) return reject(err);
            resolve({ changes: this.changes, lastID: this.lastID });
        });
    });
}

function get(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => {
            if (err) return reject(err);
            resolve(row || null);
        });
    });
}

function all(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => {
            if (err) return reject(err);
            resolve(rows || []);
        });
    });
}

// Raíz simple
app.get('/', (_req, res) => {
    res.type('html').send(`
    <h1>Employees API</h1>
    <p>Rutas:</p>
    <ul>
      <li>GET /employees</li>
      <li>GET /employees/:id</li>
      <li>POST /employees</li>
      <li>PUT /employees/:id</li>
      <li>DELETE /employees/:id</li>
    </ul>
  `);
});

// Listar empleados (con filtro opcional por role o q=texto en name/email)
app.get('/employees', async (req, res) => {
    const db = dbConnection();
    try {
        const { role, q } = req.query;
        const clauses = [];
        const params = [];

        if (role) {
            clauses.push('role = ?');
            params.push(role);
        }
        if (q) {
            clauses.push('(name LIKE ? OR email LIKE ?)');
            params.push(`%${q}%`, `%${q}%`);
        }

        const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
        const rows = await all(
            db,
            `SELECT id, name, email, role, salary, hired_at FROM employees ${where} ORDER BY id DESC`,
            params
        );
        res.json(rows);
    } catch (e) {
        res.status(500).json({ error: e.message });
    } finally {
        db.close();
    }
});

// Obtener un empleado por ID
app.get('/employees/:id', async (req, res) => {
    const db = dbConnection();
    try {
        const row = await get(
            db,
            `SELECT id, name, email, role, salary, hired_at FROM employees WHERE id = ?`,
            [req.params.id]
        );
        if (!row) return res.status(404).json({ error: 'Empleado no encontrado' });
        res.json(row);
    } catch (e) {
        res.status(500).json({ error: e.message });
    } finally {
        db.close();
    }
});

// Crear empleado
app.post('/employees', async (req, res) => {
    const db = dbConnection();
    try {
        const { name, email, role, salary = 0, hired_at } = req.body || {};
        if (!name || !email || !role) {
            return res.status(400).json({ error: 'name, email y role son obligatorios' });
        }

        const { lastID } = await run(
            db,
            `INSERT INTO employees (name, email, role, salary, hired_at)
       VALUES (?, ?, ?, ?, COALESCE(?, datetime('now')))`,
            [name, email, role, salary, hired_at || null]
        );

        const created = await get(
            db,
            `SELECT id, name, email, role, salary, hired_at FROM employees WHERE id = ?`,
            [lastID]
        );
        res.status(201).json(created);
    } catch (e) {
        const isUnique = /UNIQUE constraint failed: employees.email/i.test(e.message);
        res.status(isUnique ? 409 : 500).json({ error: isUnique ? 'Email ya existe' : e.message });
    } finally {
        db.close();
    }
});

// Actualizar empleado (PUT reemplaza campos enviados)
app.put('/employees/:id', async (req, res) => {
    const db = dbConnection();
    try {
        const id = req.params.id;
        const existing = await get(db, `SELECT id FROM employees WHERE id = ?`, [id]);
        if (!existing) return res.status(404).json({ error: 'Empleado no encontrado' });

        const { name, email, role, salary, hired_at } = req.body || {};

        // Construye SET dinámico solo con campos presentes
        const sets = [];
        const params = [];

        if (name !== undefined) { sets.push('name = ?'); params.push(name); }
        if (email !== undefined) { sets.push('email = ?'); params.push(email); }
        if (role !== undefined) { sets.push('role = ?'); params.push(role); }
        if (salary !== undefined) { sets.push('salary = ?'); params.push(salary); }
        if (hired_at !== undefined) { sets.push('hired_at = ?'); params.push(hired_at); }

        if (!sets.length) return res.status(400).json({ error: 'No hay cambios para aplicar' });

        params.push(id);
        await run(db, `UPDATE employees SET ${sets.join(', ')} WHERE id = ?`, params);

        const updated = await get(
            db,
            `SELECT id, name, email, role, salary, hired_at FROM employees WHERE id = ?`,
            [id]
        );
        res.json(updated);
    } catch (e) {
        const isUnique = /UNIQUE constraint failed: employees.email/i.test(e.message);
        res.status(isUnique ? 409 : 500).json({ error: isUnique ? 'Email ya existe' : e.message });
    } finally {
        db.close();
    }
});

// Borrar empleado
app.delete('/employees/:id', async (req, res) => {
    const db = dbConnection();
    try {
        const { changes } = await run(db, `DELETE FROM employees WHERE id = ?`, [req.params.id]);
        if (!changes) return res.status(404).json({ error: 'Empleado no encontrado' });
        res.json({ ok: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    } finally {
        db.close();
    }
});

app.listen(PORT, () => {
    console.log(`Employees API escuchando en http://localhost:${PORT}`);
});
