import { app } from "./app.js";

const PORTA = Number(process.env.PORTA ?? 3333);
app.listen(PORTA, "0.0.0.0", () => {
  console.log(`API em http://localhost:${PORTA}/api`);
});
