// Usuwa wszystkie konta i sesje. Budynki, piętra i mapy pozostają nietknięte.
import { openDatabase } from './database.mjs';

const { db, file } = openDatabase();
db.exec('DELETE FROM sessions; DELETE FROM users;');
db.close();
console.log(`Usunięto konta z bazy ${file}. Odśwież aplikację, aby utworzyć nowe konto administratora.`);
