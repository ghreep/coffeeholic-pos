const express = require("express");
const { Pool } = require("pg");
const path = require("path");
const app = express();
app.use(express.json({limit:"1mb"}));
app.use(express.static(path.join(__dirname,"public")));
const PORT = process.env.PORT || 3000;
const PIN = process.env.APP_PIN || "1234";
const pool = process.env.DATABASE_URL ? new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL.includes("localhost") ? false : { rejectUnauthorized:false }
}) : null;
const menu = [
["Hot Drinks","Hot chocolate classic",65],["Hot Drinks","Hot chocolate marshmallow",75],["Hot Drinks","Hot chocolate brownie",75],["Hot Drinks","Hot chocolate oreo",75],["Hot Drinks","Sahlab",60],["Hot Drinks","Nuts sahlab",80],["Hot Drinks","Hot cider",45],["Hot Drinks","Coffee",25],["Hot Drinks","Double coffee",35],["Hot Drinks","French coffee",45],["Hot Drinks","Nutella coffee",55],["Hot Drinks","Espresso",35],["Hot Drinks","Double espresso",45],["Hot Drinks","Spanish latte",70],["Hot Drinks","Tea",15],["Hot Drinks","Flavored tea",25],["Hot Drinks","Green tea",20],["Hot Drinks","Milk tea",35],["Hot Drinks","Herbs",20],["Hot Drinks","Nescafe",45],["Hot Drinks","Cappuccino",55],["Hot Drinks","Latte",55],["Hot Drinks","Mocha",55],["Hot Drinks","Indomi",15],
["Iced","Ice coffee",50],["Iced","Ice latte",60],["Iced","Ice spanish latte",70],["Iced","Ice mocha",60],["Iced","Caramel frappe",65],["Iced","Add Double Shot",15],
["Mojitos","Classic",50],["Mojitos","Blueberry",50],["Mojitos","Strawberry",50],["Mojitos","Watermelon",50],["Mojitos","Passion",50],["Mojitos","Peach",50],
["Milkshake","Nutella",70],["Milkshake","Oreo",65],["Milkshake","Loutes",70],["Milkshake","Caramel",60],["Milkshake","Blueberry",60],["Milkshake","Vanilla",55],["Milkshake","Strawberry",65],
["Smoothies","Blueberry",55],["Smoothies","Passion",55],["Smoothies","Peach",55],["Smoothies","Strawberry",55],["Smoothies","Gawafa",55],
["Fresh Juices","Mango",55],["Fresh Juices","Strawberry",50],["Fresh Juices","Gawafa",45],["Fresh Juices","Lemon",40],["Fresh Juices","Lemonmint",45]
];
async function init(){
 if(!pool) return;
 await pool.query(`CREATE TABLE IF NOT EXISTS orders(id BIGSERIAL PRIMARY KEY, created_at TIMESTAMPTZ DEFAULT NOW(), items JSONB NOT NULL, total NUMERIC(10,2) NOT NULL, notes TEXT)`);
 await pool.query(`CREATE TABLE IF NOT EXISTS expenses(id BIGSERIAL PRIMARY KEY, created_at TIMESTAMPTZ DEFAULT NOW(), category TEXT NOT NULL, description TEXT, amount NUMERIC(10,2) NOT NULL)`);
}
function auth(req,res,next){ if(req.path==="/api/login"||req.path==="/healthz") return next(); if(req.get("x-app-pin")!==PIN) return res.status(401).json({error:"Wrong PIN"}); next(); }
app.use("/api",auth);
app.post("/api/login",(req,res)=>res.json({ok:req.body.pin===PIN}));
app.get("/api/menu",(req,res)=>res.json(menu.map(([category,name,price])=>({category,name,price}))));
app.get("/api/orders",async(req,res)=>{try{const q=await pool.query("SELECT id,created_at,items,total,notes FROM orders ORDER BY created_at DESC LIMIT 500");res.json(q.rows)}catch(e){res.status(500).json({error:e.message})}});
app.post("/api/orders",async(req,res)=>{try{const {items,notes}=req.body;if(!Array.isArray(items)||!items.length) return res.status(400).json({error:"Add at least one drink"});const total=items.reduce((s,x)=>s+Number(x.price||0),0);const q=await pool.query("INSERT INTO orders(items,total,notes) VALUES($1,$2,$3) RETURNING *",[JSON.stringify(items),total,String(notes||"")]);res.json(q.rows[0])}catch(e){res.status(500).json({error:e.message})}});
app.delete("/api/orders/:id",async(req,res)=>{try{await pool.query("DELETE FROM orders WHERE id=$1",[req.params.id]);res.json({ok:true})}catch(e){res.status(500).json({error:e.message})}});
app.get("/api/expenses",async(req,res)=>{try{const q=await pool.query("SELECT * FROM expenses ORDER BY created_at DESC LIMIT 1000");res.json(q.rows)}catch(e){res.status(500).json({error:e.message})}});
app.post("/api/expenses",async(req,res)=>{try{const {category,description,amount}=req.body;if(!Number(amount)||Number(amount)<=0)return res.status(400).json({error:"Enter a valid amount"});const q=await pool.query("INSERT INTO expenses(category,description,amount) VALUES($1,$2,$3) RETURNING *",[category||"Other",description||"",amount]);res.json(q.rows[0])}catch(e){res.status(500).json({error:e.message})}});
app.get("/api/summary",async(req,res)=>{try{const month=req.query.month||new Date().toISOString().slice(0,7);const a=await pool.query("SELECT COALESCE(SUM(total),0) sales,COUNT(*) orders FROM orders WHERE to_char(created_at AT TIME ZONE 'Africa/Cairo','YYYY-MM')=$1",[month]);const b=await pool.query("SELECT COALESCE(SUM(amount),0) expenses FROM expenses WHERE to_char(created_at AT TIME ZONE 'Africa/Cairo','YYYY-MM')=$1",[month]);const best=await pool.query("SELECT item->>'name' name,COUNT(*) count FROM orders CROSS JOIN LATERAL jsonb_array_elements(items) item WHERE to_char(created_at AT TIME ZONE 'Africa/Cairo','YYYY-MM')=$1 GROUP BY name ORDER BY count DESC LIMIT 5",[month]);res.json({month,sales:Number(a.rows[0].sales),orders:Number(a.rows[0].orders),expenses:Number(b.rows[0].expenses),net:Number(a.rows[0].sales)-Number(b.rows[0].expenses),average:a.rows[0].orders?Number(a.rows[0].sales)/Number(a.rows[0].orders):0,best:best.rows})}catch(e){res.status(500).json({error:e.message})}});
app.get("/healthz",(req,res)=>res.send("ok"));
init().then(()=>app.listen(PORT,()=>console.log("Coffeeholic POS listening on "+PORT))).catch(e=>{console.error(e);process.exit(1)});
