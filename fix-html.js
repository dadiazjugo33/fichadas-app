const fs = require('fs');
let html = fs.readFileSync('public/index.html', 'utf8');

if (!html.includes('function delPeriod()')) {
    html = html.replace('</script>', `
function delPeriod() {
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
</script>`);
    fs.writeFileSync('public/index.html', html);
    console.log('Fixed');
}