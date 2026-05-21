const fs = require('fs');

// 1. Update server.js
let serverCode = fs.readFileSync('server.js', 'utf8');
serverCode = serverCode.replace(
    "if (['del', 'del_row'].includes(tipo) && pass !== '2500') {",
    "if (['del', 'del_row', 'del_period'].includes(tipo) && pass !== '2500') {"
);

const delRowLogic = `        if (tipo === 'del_row') {`;
const delPeriodLogic = `        if (tipo === 'del_period') {
            const { error } = await supabase.from('fichadas')
                .delete()
                .gte('dia_hora', req.body.periodo + '-01 00:00:00')
                .lte('dia_hora', req.body.periodo + '-31 23:59:59');
            if (error) throw error;
            return res.send("Período eliminado correctamente.");
        }

        if (tipo === 'del_row') {`;
serverCode = serverCode.replace(delRowLogic, delPeriodLogic);
fs.writeFileSync('server.js', serverCode);

// 2. Update public/index.html
let htmlCode = fs.readFileSync('public/index.html', 'utf8');

// add UI
const clrBtn = `<button class="btn-cl" onclick="clr()">✕ Limpiar</button>`;
const newUI = `<button class="btn-cl" onclick="clr()">✕ Limpiar</button>
<div style="border-left: 1px solid var(--border); margin: 0 10px;"></div>
<div class="fg"><label style="color:#f85149;">Eliminar Período</label>
<div style="display:flex;gap:5px;">
<select id="selPeriodo"><option value="">Seleccione...</option></select>
<button class="btn-cl" style="background:rgba(248,81,73,.15);color:#f85149;border:1px solid rgba(248,81,73,.3);" onclick="delPeriod()" title="Eliminar el período seleccionado">🗑️</button>
</div>
</div>`;
htmlCode = htmlCode.replace(clrBtn, newUI);

// add to loadData
const deptoLogic = `document.getElementById('fD').innerHTML = dOptions;`;
const periodLogic = `document.getElementById('fD').innerHTML = dOptions;
            
            // Poblar selector de periodos
            var periodos = [...new Set(data.map(d => d.fecha.substring(0, 7)))].sort().reverse();
            var pOptions = '<option value="">Período...</option>' + periodos.map(p => '<option value="' + p + '">' + p.split('-').reverse().join('-') + '</option>').join('');
            if (document.getElementById('selPeriodo')) document.getElementById('selPeriodo').innerHTML = pOptions;`;
htmlCode = htmlCode.replace(deptoLogic, periodLogic);

// add JS function
const jsFuncs = `// ==============================
// 4. FILTROS Y EXPORTAR
// ==============================`;
const newFunc = `function delPeriod() {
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
}

// ==============================
// 4. FILTROS Y EXPORTAR
// ==============================`;
htmlCode = htmlCode.replace(jsFuncs, newFunc);

fs.writeFileSync('public/index.html', htmlCode);
console.log("Patch aplicado correctamente");