import initSqlJs from 'sql.js';
import { readFileSync, writeFileSync, existsSync } from 'fs';

class Database {
  constructor(sqlDb, filePath) {
    this._db = sqlDb;
    this._path = filePath;
  }

  static async open(filePath) {
    const SQL = await initSqlJs();
    let sqlDb;
    if (existsSync(filePath)) {
      const buf = readFileSync(filePath);
      sqlDb = new SQL.Database(buf);
    } else {
      sqlDb = new SQL.Database();
    }
    return new Database(sqlDb, filePath);
  }

  _save() {
    const data = this._db.export();
    writeFileSync(this._path, Buffer.from(data));
  }

  exec(sql) {
    this._db.run(sql);
    this._save();
  }

  pragma() {}

  prepare(sql) {
    const self = this;
    return {
      get(...params) {
        try {
          const stmt = self._db.prepare(sql);
          if (params.length) stmt.bind(params);
          let row = null;
          if (stmt.step()) row = stmt.getAsObject();
          stmt.free();
          return row || undefined;
        } catch { return undefined; }
      },
      all(...params) {
        try {
          const stmt = self._db.prepare(sql);
          if (params.length) stmt.bind(params);
          const rows = [];
          while (stmt.step()) rows.push(stmt.getAsObject());
          stmt.free();
          return rows;
        } catch { return []; }
      },
      run(...params) {
        self._db.run(sql, params);
        self._save();
        const res = self._db.exec("SELECT last_insert_rowid() as id");
        const lastInsertRowid = res.length ? res[0].values[0][0] : 0;
        const changes = self._db.getRowsModified();
        return { lastInsertRowid, changes };
      }
    };
  }
}

export default Database;
