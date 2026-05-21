require('dotenv').config();
const express = require('express');
const multer = require('multer');
const xlsx = require('xlsx');
const { createClient } = require('@supabase/supabase-js');
const path = require('path');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Inicializar Supabase
const supabaseUrl = process.env.SUPABASE_URL || '';
const supabaseKey = process.env.SUPABASE_KEY || '';
const supabase = createClient(supabaseUrl, supabaseKey);

// Configurar multer para subida en memoria
const upload = multer({ storage: multer.memoryStorage() });

// ==========================================
// 1. ENDPOINT: Obtener Fichadas (El "Inyector de Datos")
// ==========================================
app.get('/api/fichadas', async (req, res) => {
    try {
        let allData = [];
        let hasMore = true;
        let from = 0;
        const step = 1000;
        
        while (hasMore) {
            const { data, error } = await supabase.from('fichadas').select('*').range(from, from + step - 1);
            if (error) throw error;
            if (data.length > 0) {
                allData = allData.concat(data);
                from += step;
            }
            if (data.length < step) {
                hasMore = false;
            }
        }

        // Filtro de seguridad
        const registros = allData.filter(r => r && r.ac_no);
        const grupos = {};

        registros.forEach(r => {
            const raw = r.dia_hora || '';
            const sep = raw.includes('T') ? 'T' : ' ';
            const partes = raw.split(sep);
            let fecha = partes[0] || '';
            const hora = (partes[1] || '').substring(0, 5);
            const tipoF = String(r.estado || '').toLowerCase();

            // LÓGICA HORAS NOCTURNAS
            if (tipoF.includes('salida')) {
                const hh = parseInt(hora.substring(0, 2));
                if (hh < 11) {
                    let d = new Date(fecha + 'T12:00:00');
                    d.setDate(d.getDate() - 1);
                    fecha = d.toISOString().split('T')[0];
                }
            }

            const key = String(r.ac_no) + '_' + fecha;
            if (!grupos[key]) {
                grupos[key] = { id: r.id, ac_no: String(r.ac_no||''), nombre: String(r.nombre||''), depto: String(r.departamento||''), fecha: fecha, eventos: [] };
            }
            grupos[key].eventos.push({ tipo: String(r.estado||''), hora: hora, id: String(r.id||''), ts: raw });
        });

        const dProc = Object.values(grupos).map(g => {
            g.eventos.sort((a,b) => a.ts.localeCompare(b.ts));
            const ent = g.eventos.filter(x => x.tipo.toLowerCase().includes('entrada'));
            const sal = g.eventos.filter(x => x.tipo.toLowerCase().includes('salida'));
            let mins = 0;
            
            for (let i = 0; i < Math.min(ent.length, sal.length, 3); i++) {
                const p1 = ent[i].hora.split(':').map(Number);
                const p2 = sal[i].hora.split(':').map(Number);
                if (p1.length>=2 && p2.length>=2) {
                    let mEnt = p1[0]*60+p1[1];
                    let mSal = p2[0]*60+p2[1];
                    if (mSal < mEnt) mSal += 1440;
                    mins += Math.max(0, mSal - mEnt);
                }
            }
            
            const hF = Math.floor(mins / 60);
            const mF = mins % 60;
            const horasFormat = String(hF).padStart(2, '0') + ':' + String(mF).padStart(2, '0');

            return {
                id: String(g.id||''), ac_no: g.ac_no, nombre: g.nombre, depto: g.depto, fecha: g.fecha,
                ing1: ent[0]?ent[0].hora:'-', sal1: sal[0]?sal[0].hora:'-',
                ing2: ent[1]?ent[1].hora:'-', sal2: sal[1]?sal[1].hora:'-',
                ing3: ent[2]?ent[2].hora:'-', sal3: sal[2]?sal[2].hora:'-',
                ing1_id: ent[0]?ent[0].id:'', sal1_id: sal[0]?sal[0].id:'',
                ing2_id: ent[1]?ent[1].id:'', sal2_id: sal[1]?sal[1].id:'',
                ing3_id: ent[2]?ent[2].id:'', sal3_id: sal[2]?sal[2].id:'',
                horas: horasFormat,
                minsRaw: mins,
                estado: ent.length===sal.length?'OK':'REVISAR'
            };
        }).sort((a,b) => b.fecha.localeCompare(a.fecha));

        res.json(dProc);
    } catch (err) {
        console.error("Error en /api/fichadas:", err);
        res.status(500).json({ error: err.message });
    }
});

// ==========================================
// 2. ENDPOINT: Subida de Archivos (Upload)
// ==========================================
app.post('/api/upload', upload.single('data'), async (req, res) => {
    try {
        if (!req.file) throw new Error("No se adjuntó ningún archivo.");

        // Leer Excel
        const workbook = xlsx.read(req.file.buffer, { type: 'buffer' });
        const sheetName = workbook.SheetNames[0];
        const data = xlsx.utils.sheet_to_json(workbook.Sheets[sheetName], { raw: true });

        let minD = '9999-12-31';
        let maxD = '1000-01-01';
        const parsed = [];

        data.forEach(j => {
            if (!j['Nombre']) return;
            const acno = j['AC Nº'] || j['AC No'] || j['AC_NO'];
            if (!acno) return;

            let rawD = j["Dia/Hora"] || j["Día/Hora"];
            if (!rawD) return;

            let iso = '';
            if (typeof rawD === 'number') {
                iso = new Date(Math.round((rawD - 25569) * 86400 * 1000)).toISOString();
            } else {
                // Parse date string assuming reasonable standard or ISO
                let strD = rawD.replace(/(\d{2})\/(\d{2})\/(\d{4})/, '$3-$2-$1'); // Quick convert DD/MM/YYYY to YYYY-MM-DD
                try {
                    iso = new Date(strD).toISOString();
                } catch(e) {
                    iso = new Date(rawD).toISOString(); // fallback
                }
            }

            const clean = iso.replace('T', ' ').split('.')[0];
            const dOnly = clean.split(' ')[0];

            if (dOnly < minD) minD = dOnly;
            if (dOnly > maxD) maxD = dOnly;

            parsed.push({
                ac_no: String(acno),
                nombre: String(j["Nombre"]||''),
                departamento: String(j["Departamento"]||''),
                dia_hora: clean,
                estado: String(j["Estado"]||'')
            });
        });

        if (parsed.length === 0) throw new Error("El archivo no contiene registros válidos.");
        if (minD === '9999-12-31') throw new Error("No se pudo detectar un rango de fechas válido.");

        // 1. Borrar Rango en Supabase
        const { error: delError } = await supabase.from('fichadas')
            .delete()
            .gte('dia_hora', minD + ' 00:00:00')
            .lte('dia_hora', maxD + ' 23:59:59');
        
        if (delError) throw delError;

        // 2. Insertar en lotes de 3000 (Bulk insert rápido)
        for (let i = 0; i < parsed.length; i += 3000) {
            const chunk = parsed.slice(i, i + 3000);
            const { error: insError } = await supabase.from('fichadas').insert(chunk);
            if (insError) throw insError;
        }

        res.json({ success: true, message: "Archivo procesado y guardado correctamente." });
    } catch (err) {
        console.error("Error en /api/upload:", err);
        res.status(500).json({ error: err.message });
    }
});

// ==========================================
// 3. ENDPOINT: Operaciones CRUD
// ==========================================
app.post('/api/crud', async (req, res) => {
    try {
        const { tipo, pass, id, ac_no, fecha, nombre, departamento, dia_hora, estado } = req.body;

        // Validaciones de claves
        if (['edit', 'create'].includes(tipo) && pass !== '5000') {
            return res.status(401).send("Clave 5000 incorrecta.");
        }
        if (['del', 'del_row', 'del_period'].includes(tipo) && pass !== '2500') {
            return res.status(401).send("Clave 2500 incorrecta.");
        }

        if (tipo === 'edit') {
            const { error } = await supabase.from('fichadas')
                .update({ ac_no, nombre, departamento, dia_hora, estado })
                .eq('id', id);
            if (error) throw error;
            return res.send("Registro actualizado correctamente.");
        }

        if (tipo === 'create') {
            const { error } = await supabase.from('fichadas')
                .insert([{ ac_no, nombre, departamento, dia_hora, estado }]);
            if (error) throw error;
            return res.send("Nuevo registro creado correctamente.");
        }

        if (tipo === 'del') {
            const { error } = await supabase.from('fichadas').delete().eq('id', id);
            if (error) throw error;
            return res.send("Registro eliminado correctamente.");
        }

        if (tipo === 'del_period') {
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
                    let nextP = `${nextY}-${String(nextM).padStart(2, '0')}-01 00:00:00`;
                    let curP = `${p}-01 00:00:00`;
                    
                    const { error } = await supabase.from('fichadas').delete()
                        .gte('dia_hora', curP)
                        .lt('dia_hora', nextP);
                    if (error) throw error;
                }
                return res.send("Períodos eliminados correctamente.");
            }
            return res.status(400).send("Parámetros inválidos");
        }

        if (tipo === 'del_row') {
            const { error } = await supabase.from('fichadas')
                .delete()
                .eq('ac_no', ac_no)
                .gte('dia_hora', fecha + ' 00:00:00')
                .lte('dia_hora', fecha + ' 23:59:59');
            if (error) throw error;
            return res.send("Día completo eliminado correctamente.");
        }

        res.status(400).send("Comando no reconocido.");
    } catch (err) {
        console.error("Error en /api/crud:", err);
        res.status(500).send("Error interno: " + err.message);
    }
});

// Iniciar Servidor o Exportar para Vercel
const PORT = process.env.PORT || 3000;
if (process.env.NODE_ENV !== 'production') {
    app.listen(PORT, () => {
        console.log(`Servidor de Fichadas corriendo en http://localhost:${PORT}`);
    });
}
module.exports = app;
