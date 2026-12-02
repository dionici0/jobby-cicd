import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { encodeId as encodeIdSqids } from "@/lib/utils/hash"
import { encodeId } from "@/lib/hash"
import { ModalidadTrabajo, TipoContrato, Prisma } from "@prisma/client"
import { filtroVacanteVisibleParaEstudiantes } from "@/lib/vacanteEstatus"

export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
    try {
        const searchParams = request.nextUrl.searchParams
        const search = searchParams.get("search") || ""
        const limitParam = searchParams.get("limit")
        const pageParam = searchParams.get("page")
        const modalidad = searchParams.get("modalidad")
        const tipo_contrato = searchParams.get("tipo_contrato")

        // Determinar URL base para enlaces y códigos QR
        const origin = request.nextUrl.origin
        const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 
                        (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 
                        (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : origin))

        // 1. Paginación
        let limit = 20
        if (limitParam) {
            const parsedLimit = parseInt(limitParam, 10)
            if (!isNaN(parsedLimit) && parsedLimit > 0) {
                limit = Math.min(parsedLimit, 100)
            }
        }

        let page = 1
        if (pageParam) {
            const parsedPage = parseInt(pageParam, 10)
            if (!isNaN(parsedPage) && parsedPage > 0) {
                page = parsedPage
            }
        }

        const skip = (page - 1) * limit

        // 2. Construcción de filtros: abiertas, vigentes y de empresas visibles (RN-VAC-04, RN-GEN-05)
        const conditions: Prisma.VacanteWhereInput[] = [filtroVacanteVisibleParaEstudiantes()]

        // Filtro por texto libre
        if (search.trim()) {
            conditions.push({
                OR: [
                    { titulo: { contains: search, mode: "insensitive" } },
                    { descripcion: { contains: search, mode: "insensitive" } },
                    {
                        empresa: {
                            nombre_comercial: { contains: search, mode: "insensitive" },
                        },
                    },
                ],
            })
        }

        // Filtro por modalidad
        if (modalidad) {
            const upperModalidad = modalidad.toUpperCase()
            if (["PRESENCIAL", "HIBRIDO", "REMOTO"].includes(upperModalidad)) {
                conditions.push({ modalidad: upperModalidad as ModalidadTrabajo })
            }
        }

        // Filtro por tipo de contrato
        if (tipo_contrato) {
            const upperContrato = tipo_contrato.toUpperCase()
            if (["ESTADIA", "MEDIO_TIEMPO", "TIEMPO_COMPLETO"].includes(upperContrato)) {
                conditions.push({ tipo_contrato: upperContrato as TipoContrato })
            }
        }

        const where = { AND: conditions }

        // 3. Consultar base de datos
        const total = await prisma.vacante.count({ where })
        const vacantes = await prisma.vacante.findMany({
            where,
            skip,
            take: limit,
            orderBy: { createdAt: "desc" },
            include: {
                empresa: {
                    select: {
                        id: true,
                        nombre_comercial: true,
                        logo_url: true,
                        municipio: true,
                        estado: true,
                    },
                },
            },
        })

        // 4. Formatear y añadir URLs y QRs listos para la TV
        const items = vacantes.map((v) => {
            const empresaId = v.empresaId || v.empresa?.id
            const empresaHash = encodeId(empresaId)
            const vacanteHash = encodeId(v.id)
            const publicUrl = `${baseUrl}/perfil-publico-empresa/${empresaHash}?vacante=${vacanteHash}`
            const shortUrl = `${baseUrl}/e/${empresaHash}?vacante=${vacanteHash}`
            const directVacanteUrl = `${baseUrl}/v/${vacanteHash}`
            const qrUrl = `${baseUrl}/api/qr?data=${encodeURIComponent(shortUrl)}&dark=009374`

            return {
                id: v.id,
                idHash: encodeIdSqids(v.id), // Mantiene compatibilidad con clientes existentes (ej. QTmmV9)
                idHashBase36: vacanteHash,
                empresaId: empresaId,
                titulo: v.titulo,
                descripcion: v.descripcion,
                tipo_contrato: v.tipo_contrato,
                modalidad: v.modalidad,
                estado: v.estado,
                municipio: v.municipio,
                sueldo_min: v.sueldo_min,
                sueldo_max: v.sueldo_max,
                horario: v.horario,
                fecha_limite: v.fecha_limite ? v.fecha_limite.toISOString() : null,
                createdAt: v.createdAt.toISOString(),
                empresa: v.empresa
                    ? {
                        id: v.empresa.id,
                        idHash: empresaHash,
                        nombre_comercial: v.empresa.nombre_comercial,
                        logo_url: v.empresa.logo_url,
                        municipio: v.empresa.municipio,
                        estado: v.empresa.estado,
                    }
                    : null,
                url: publicUrl,
                shortUrl: shortUrl,
                directVacanteUrl: directVacanteUrl,
                qrUrl: qrUrl,
            }
        })

        return NextResponse.json({
            success: true,
            data: items,
            pagination: {
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit),
            },
        })
    } catch (error) {
        console.error("Error en GET /api/vacantes:", error)
        return NextResponse.json(
            { success: false, error: "Error interno del servidor" },
            { status: 500 }
        )
    }
}

