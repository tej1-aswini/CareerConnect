const bcrypt = require("bcryptjs");
const mysql = require("mysql2/promise");
const readline = require("readline");
require("dotenv").config();

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(resolve => rl.question(question, answer => {
    rl.close();
    resolve(answer.trim());
  }));
}

function askPassword(question) {
  return new Promise((resolve, reject) => {
    const input = process.stdin;
    if (!input.isTTY || typeof input.setRawMode !== "function") {
      return reject(new Error("Run this command in an interactive terminal so the password can be masked."));
    }

    let password = "";
    process.stdout.write(question);
    input.setEncoding("utf8");
    input.setRawMode(true);
    input.resume();
    const onData = character => {
      if (character === "\u0003") {
        input.setRawMode(false);
        input.pause();
        input.removeListener("data", onData);
        process.stdout.write("\n");
        return reject(new Error("Admin creation cancelled."));
      }
      if (character === "\r" || character === "\n") {
        input.setRawMode(false);
        input.pause();
        input.removeListener("data", onData);
        process.stdout.write("\n");
        return resolve(password);
      }
      if (character === "\u0008" || character === "\u007f") {
        password = password.slice(0, -1);
        process.stdout.write("\b \b");
      } else if (character >= " ") {
        password += character;
        process.stdout.write("*");
      }
    };
    input.on("data", onData);
  });
}

async function main() {
  const name = await ask("Admin name: ");
  const email = (await ask("Admin email: ")).toLowerCase();
  const password = await askPassword("Admin password (8-72 characters): ");
  if (!name || name.length > 100 || !/^\S+@\S+\.\S+$/.test(email) || email.length > 254) {
    throw new Error("Enter a valid name and email address.");
  }
  if (password.length < 8 || password.length > 72) {
    throw new Error("Password must be between 8 and 72 characters.");
  }

  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });
  try {
    const passwordHash = await bcrypt.hash(password, 12);
    await connection.execute(
      "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'admin')",
      [name, email, passwordHash],
    );
    console.log(`Admin account created for ${email}.`);
  } finally {
    await connection.end();
  }
}

main().catch(error => {
  console.error(error.code === "ER_DUP_ENTRY" ? "An account with that email already exists." : error.message);
  process.exitCode = 1;
});
