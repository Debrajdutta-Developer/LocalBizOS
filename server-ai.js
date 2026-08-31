import { fileURLToPath } from 'node:url'
import { createLocalBizServer as createBaseServer } from './server-sms.js'

const clean=(v,m=1200)=>String(v??'').trim().slice(0,m)
function json(res,status,data){if(res.writableEnded)return;res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store'});res.end(JSON.stringify(data))}
async function readBody(req,max=256*1024){let n=0,parts=[];for await(const c of req){n+=c.length;if(n>max)throw Object.assign(new Error('body_too_large'),{status:413});parts.push(c)}return Buffer.concat(parts)}
const money=n=>`₹${Number(n||0).toLocaleString('en-IN',{maximumFractionDigits:2})}`
function includesAny(q,words){return words.some(w=>q.includes(w))}
function snapshot(db){
 const sales=db.prepare('SELECT COALESCE(SUM(total),0) sales,COALESCE(SUM(paid),0) collected,COALESCE(SUM(total-paid),0) due,COUNT(*) invoices FROM invoices').get()
 const purchases=db.prepare('SELECT COALESCE(SUM(total),0) total FROM purchases').get()
 const expenses=db.prepare('SELECT COALESCE(SUM(amount),0) total FROM expenses').get()
 const counts={customers:db.prepare('SELECT COUNT(*) n FROM customers').get().n,suppliers:db.prepare('SELECT COUNT(*) n FROM suppliers').get().n,products:db.prepare('SELECT COUNT(*) n FROM products').get().n}
 const low=db.prepare('SELECT name,stock,low_stock lowStock,unit FROM products WHERE stock<=low_stock ORDER BY stock ASC LIMIT 8').all()
 const topDue=db.prepare("SELECT customer_name customerName,ROUND(SUM(total-paid),2) due FROM invoices GROUP BY customer_name HAVING SUM(total-paid)>0 ORDER BY due DESC LIMIT 8").all()
 const recent=db.prepare('SELECT invoice_no invoiceNo,customer_name customerName,total,paid,status,created_at createdAt FROM invoices ORDER BY created_at DESC LIMIT 5').all()
 const profit=Number(sales.sales||0)-Number(purchases.total||0)-Number(expenses.total||0)
 return {sales:Number(sales.sales||0),collected:Number(sales.collected||0),due:Number(sales.due||0),invoices:Number(sales.invoices||0),purchases:Number(purchases.total||0),expenses:Number(expenses.total||0),profit,counts,lowStock:low,topDue,recent}
}
function answer(db,question){
 const q=clean(question).toLowerCase(),s=snapshot(db)
 if(!q)return {answer:'Ask me about sales, profit, dues, GST, customers, invoices or low stock.',kind:'help',snapshot:s}
 if(includesAny(q,['overview','summary','dashboard','business kemon','business status','সব','সারাংশ']))return {kind:'overview',answer:`Sales ${money(s.sales)}, collected ${money(s.collected)}, due ${money(s.due)}, estimated operating result ${money(s.profit)}. You have ${s.invoices} invoices, ${s.counts.customers} customers and ${s.lowStock.length} low-stock items.`,snapshot:s}
 if(includesAny(q,['profit',' লাভ','লাভ','income vs expense']))return {kind:'profit',answer:`Estimated operating result is ${money(s.profit)} = sales ${money(s.sales)} − purchases ${money(s.purchases)} − expenses ${money(s.expenses)}. This is a management estimate, not a statutory profit statement.`,snapshot:s}
 if(includesAny(q,['due','outstanding','বাকি','পাওনা']))return {kind:'due',answer:s.topDue.length?`Total receivable is ${money(s.due)}. Highest dues: ${s.topDue.slice(0,5).map(x=>`${x.customerName} ${money(x.due)}`).join(', ')}.`:`No customer dues are recorded right now.`,snapshot:s}
 if(includesAny(q,['low stock','stock low','কম স্টক','reorder']))return {kind:'stock',answer:s.lowStock.length?`Low-stock attention: ${s.lowStock.map(x=>`${x.name} (${x.stock} ${x.unit||'pcs'})`).join(', ')}.`:'No products are currently at or below their low-stock threshold.',snapshot:s}
 if(includesAny(q,['sales','বিক্রি']))return {kind:'sales',answer:`Recorded sales are ${money(s.sales)} across ${s.invoices} invoices. Collected ${money(s.collected)}; remaining receivable ${money(s.due)}.`,snapshot:s}
 if(includesAny(q,['customer','কাস্টমার']))return {kind:'customers',answer:`There are ${s.counts.customers} customers. ${s.topDue.length?`The biggest current receivable is ${s.topDue[0].customerName} at ${money(s.topDue[0].due)}.`:'No customer receivables are currently recorded.'}`,snapshot:s}
 if(includesAny(q,['last invoice','latest invoice','শেষ বিল']))return {kind:'invoice',answer:s.recent[0]?`Latest invoice ${s.recent[0].invoiceNo} for ${s.recent[0].customerName}: ${money(s.recent[0].total)}, paid ${money(s.recent[0].paid)}, status ${s.recent[0].status}.`:'No invoice found.',snapshot:s}
 if(includesAny(q,['gst','tax','জিএসটি'])){const r=db.prepare('SELECT COALESCE(SUM(cgst),0) cgst,COALESCE(SUM(sgst),0) sgst,COALESCE(SUM(igst),0) igst,COALESCE(SUM(tax_total),0) tax FROM invoices').get();return {kind:'gst',answer:`Sales-side recorded tax: CGST ${money(r.cgst)}, SGST ${money(r.sgst)}, IGST ${money(r.igst)}, total ${money(r.tax)}. Use the GST reports module for filing-preparation data; this is not a filing confirmation.`,snapshot:s}}
 const productTerm=q.replace(/stock|price|product|item|দাম|স্টক/gi,'').trim();if(productTerm.length>=2){const p=db.prepare('SELECT name,stock,unit,sale_price salePrice,purchase_price purchasePrice,tax_rate taxRate FROM products WHERE lower(name) LIKE ? OR lower(sku) LIKE ? LIMIT 1').get(`%${productTerm}%`,`%${productTerm}%`);if(p)return {kind:'product',answer:`${p.name}: stock ${p.stock} ${p.unit||'pcs'}, sale price ${money(p.salePrice)}, GST ${p.taxRate}%.`,snapshot:s}}
 return {kind:'help',answer:'I can analyse live LocalBizOS data. Try: “business summary”, “how much due?”, “show low stock”, “profit”, “GST summary”, “latest invoice”, or ask about a product by name.',snapshot:s}
}

export function createLocalBizServer(options={}){const base=createBaseServer(options),{server,db}=base,original=server.listeners('request')[0];server.removeAllListeners('request');server.on('request',async(req,res)=>{try{const p=new URL(req.url,'http://localhost').pathname;if(p==='/api/admin/ai/ask'&&req.method==='POST'){let data;try{data=JSON.parse((await readBody(req)).toString())}catch{return json(res,400,{error:'invalid_json'})}return json(res,200,answer(db,data.question))}if(p==='/api/admin/ai/insights'&&req.method==='GET'){const s=snapshot(db),alerts=[];if(s.due>0)alerts.push({level:'warning',title:'Receivables need attention',text:`${money(s.due)} is still due from customers.`});if(s.lowStock.length)alerts.push({level:'warning',title:'Low stock detected',text:`${s.lowStock.length} items are at or below reorder threshold.`});if(s.profit<0)alerts.push({level:'danger',title:'Negative operating result',text:`Current estimate is ${money(s.profit)}.`});if(!alerts.length)alerts.push({level:'good',title:'Workspace looks healthy',text:'No immediate due, stock or operating-result alert was triggered.'});return json(res,200,{snapshot:s,alerts})}return original.call(server,req,res)}catch(e){return json(res,e.status||500,{error:e.status?e.message:'ai_copilot_error'})}});return base}
if(process.argv[1]===fileURLToPath(import.meta.url)){const{server}=createLocalBizServer(),port=Number(process.env.PORT||4242);server.listen(port,'0.0.0.0',()=>console.log(`LocalBizOS local intelligence running on http://0.0.0.0:${port}`))}
