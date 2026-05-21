const fs = require('fs');

// --- 1. Update server.js ---
let server = fs.readFileSync('server.js', 'utf8');

const oldDelPeriod = `        if (tipo === 'del_period') {
            const { error } = await supabase.from('fichadas')
                .delete()
                .gte('dia_hora', req.body.periodo + '-01 00:00:00')
                .lte('dia_hora', req.body.periodo + '-31 23:59:59');
            if (error) throw error;
            return res.send("Período eliminado correctamente.");
        }`;

const newDelPeriod = `        if (tipo === 'del_period') {
            const periodos = req.body.periodos;
            if (periodos === "ALL") {
                const { error } = await supabase.from('fichadas').delete().not('id', 'is', null);
                if (error) throw error;
                return res.send("TODOS los registros fueron eliminados correctamente.");
            } else if (Array.isArray(periodos)) {
                for (let p of periodos) {
                    let y = parseInt(p.split('-')[0]);
                    let m = parseInt(p.split('-')[1]);
                    let nextM = m === 12 ? 1 : m + 1;
                    let nextY = m === 12 ? y + 1 : y;
                    let nextP = \`\${nextY}-\${String(nextM).padStart(2, '0')}-01 00:00:00\`;
                    let curP = \`\${p}-01 00:00:00\`;
                    
                    const { error } = await supabase.from('fichadas').delete()
                        .gte('dia_hora', curP)
                        .lt('dia_hora', nextP);
                    if (error) throw error;
                }
                return res.send("Períodos eliminados correctamente.");
            }
            return res.status(400).send("Parámetros inválidos");
        }`;

if (server.includes(oldDelPeriod)) {
    server = server.replace(oldDelPeriod, newDelPeriod);
    fs.writeFileSync('server.js', server);
    console.log("server.js updated");
}

// --- 2. Update index.html ---
let html = fs.readFileSync('public/index.html', 'utf8');

const oldUI = `<div class="fg"><label style="color:#f85149;">Eliminar Período</label>
<div style="display:flex;gap:5px;">
<select id="selPeriodo"><option value="">Seleccione...</option></select>
<button class="btn-cl" style="background:rgba(248,81,73,.15);color:#f85149;border:1px solid rgba(248,81,73,.3);" onclick="delPeriod()" title="Eliminar el período seleccionado">🗑️</button>
</div>
</div>`;

const newUI = `<div class="fg"><label style="color:#f85149;">Eliminar Períodos (Ctrl+Click)</label>
<div style="display:flex;gap:5px;">
<select id="selPeriodo" multiple style="height: 50px; min-width: 100px;"></select>
<div style="display:flex; flex-direction:column; gap:5px;">
<button class="btn-cl" style="background:rgba(248,81,73,.15);color:#f85149;border:1px solid rgba(248,81,73,.3);padding:2px 5px;font-size:10px;" onclick="delSelectedPeriods()">🗑️ Selec.</button>
<button class="btn-cl" style="background:rgba(248,81,73,.15);color:#f85149;border:1px solid rgba(248,81,73,.3);padding:2px 5px;font-size:10px;" onclick="delAllPeriods()">🗑️ TODOS</button>
</div>
</div>
</div>`;

const oldJS = `var pOptions = '<option value="">Período...</option>' + periodos.map(p => '<option value="' + p + '">' + p.split('-').reverse().join('-') + '</option>').join('');`;
const newJS = `var pOptions = periodos.map(p => '<option value="' + p + '">' + p.split('-').reverse().join('-') + '</option>').join('');`;

const oldFunc = `function delPeriod() {
    var per = document.getElementById("selPeriodo").value;
    if(!per) { alert("Seleccione un período primero."); return; }
    var perDisp = per.split('-').reverse().join('-');
    var p = prompt("Clave para ELIMINAR todo el período " + perDisp + ":");
    if (p === null) return;
    if (p !== "2500") { alert("Clave incorrecta"); return; }
    if (!confirm("¿Está SEGURO de eliminar TODOS los registros del período " + perDisp + "? Esta acción no se puede deshacer.")) return;
    
    fetch("/api/crud", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tipo: "del_period", periodo: per, pass: p }) })
        .then(function (r) { return r.text(); })
        .then(function (m) { alert(m); location.reload(); })
        .catch(function () { alert("Error de conexion"); });
}`;

const newFuncs = `function delSelectedPeriods() {
    var sel = document.getElementById("selPeriodo");
    var selected = Array.from(sel.selectedOptions).map(opt => opt.value);
    if(selected.length === 0) { alert("Seleccione al menos un período manteniendo presionada la tecla Ctrl."); return; }
    
    var p = prompt("Clave para ELIMINAR " + selected.length + " período(s):");
    if (p === null) return;
    if (p !== "2500") { alert("Clave incorrecta"); return; }
    if (!confirm("¿SEGURO de eliminar TODOS los registros de " + selected.length + " período(s)? Esta acción no se puede deshacer.")) return;
    
    fetch("/api/crud", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tipo: "del_period", periodos: selected, pass: p }) })
        .then(function (r) { return r.text(); })
        .then(function (m) { alert(m); location.reload(); })
        .catch(function () { alert("Error de conexion"); });
}

function delAllPeriods() {
    var p = prompt("Clave para VACIAR LA TABLA (Eliminar TODOS los períodos):");
    if (p === null) return;
    if (p !== "2500") { alert("Clave incorrecta"); return; }
    if (!confirm("¡ADVERTENCIA MAXIMA!\\n\\n¿Está TOTALMENTE SEGURO de querer borrar ABSOLUTAMENTE TODOS los registros de la base de datos?")) return;
    
    fetch("/api/crud", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tipo: "del_period", periodos: "ALL", pass: p }) })
        .then(function (r) { return r.text(); })
        .then(function (m) { alert(m); location.reload(); })
        .catch(function () { alert("Error de conexion"); });
}`;

if (html.includes('id="selPeriodo"') && html.includes('function delPeriod()')) {
    html = html.replace(oldUI, newUI);
    html = html.replace(oldJS, newJS);
    html = html.replace(oldFunc, newFuncs);
    fs.writeFileSync('public/index.html', html);
    console.log("index.html updated");
} else {
    console.log("No found in HTML. Need exact match.");
}
