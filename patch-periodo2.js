const fs = require('fs');

let htmlCode = fs.readFileSync('public/index.html', 'utf8');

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

if (!htmlCode.includes('function delPeriod()')) {
    htmlCode = htmlCode.replace(jsFuncs, newFunc);
    fs.writeFileSync('public/index.html', htmlCode);
    console.log("HTML Patched");
} else {
    console.log("HTML already patched");
}
