using LinearAlgebra, Printf

const DISCRETE = ["response", "average", "centered", "edge", "delay", "boxes", "zero"]
const CONTINUOUS = ["boxes", "decay", "gaussian", "cancel", "triangles", "impulse"]

function discrete_preset(id)
    x = Rational{BigInt}[1,2,1,0,0]; h = Rational{BigInt}[1,1//2,1//4]; x0 = h0 = 0
    if id in ["average","centered"]
        x = Rational{BigInt}[0,0,1,3,1,0,0]
        h = id == "average" ? Rational{BigInt}[1//3,1//3,1//3] : Rational{BigInt}[1//4,1//2,1//4]
        h0 = id == "centered" ? -1 : 0
    elseif id == "edge"
        x = Rational{BigInt}[0,0,1,1,1,0]; h = Rational{BigInt}[1,-1]
    elseif id == "delay"
        x = Rational{BigInt}[0,0,1,0,0]; h0 = 1
    elseif id == "boxes"
        x = Rational{BigInt}[1,1,1]; h = copy(x)
    elseif id == "zero"
        x = zeros(Rational{BigInt},5)
    elseif id != "response"
        error("Unknown discrete preset")
    end
    (;x,h,x0,h0)
end

function discrete_output(p, op="convolution")
    lo = op == "convolution" ? p.x0+p.h0 : p.x0-p.h0-length(p.h)+1
    y = zeros(Rational{BigInt},length(p.x)+length(p.h)-1)
    # Independent exact scatter sum; the browser uses a zero-padded FFT.
    for i in eachindex(p.x), j in eachindex(p.h)
        coordinate = op == "convolution" ? (p.x0+i-1)+(p.h0+j-1) : (p.x0+i-1)-(p.h0+j-1)
        y[coordinate-lo+1] += p.x[i]*p.h[j]
    end
    [(t=lo+i-1,y=v) for (i,v) in enumerate(y)]
end

function continuous_preset(id)
    xkind="box"; hkind="box"; xw=2.; hw=2.; xs=0.; hs=0.; xn=false; hn=true
    if id == "decay"
        xw=1.; hkind="decay"; hw=.7
    elseif id == "gaussian"
        xkind="double"; hkind="gaussian"; hw=.3
    elseif id == "cancel"
        hkind="bipolar"; hw=1.; hn=false
    elseif id == "triangles"
        xkind="triangle"; hkind="triangle"; hw=1.5
    elseif id == "impulse"
        xw=.25; xs=-.125; xn=true; hkind="triangle"; hw=2.
    elseif id != "boxes"
        error("Unknown continuous preset")
    end
    (;xkind,hkind,xw,hw,xs,hs,xn,hn)
end

function shape(kind,u,w)
    kind == "gaussian" && return exp(-.5*(u/w)^2)
    kind == "decay" && return u >= 0 ? exp(-u/w) : 0.
    (u<0 || u>=w) && return 0.
    kind == "box" && return 1.
    kind == "triangle" && return 1-abs(2u/w-1)
    kind == "double" && return u<w/3 || u>=2w/3 ? 1. : 0.
    kind == "bipolar" && return u<w/2 ? 1. : -1.
    error("Unknown shape")
end
base_area(kind,w) = kind=="triangle" ? w/2 : kind=="double" ? 2w/3 : kind=="gaussian" ? sqrt(2pi)*w : kind=="bipolar" ? 0. : w
function signal(p,which,t)
    kind,w,s,n = which==:x ? (p.xkind,p.xw,p.xs,p.xn) : (p.hkind,p.hw,p.hs,p.hn)
    shape(kind,t-s,w)/(n ? base_area(kind,w) : 1.)
end
function knots(kind,w,s)
    kind=="gaussian" && return Float64[]
    kind=="decay" && return [s]
    kind in ["triangle","bipolar"] && return [s,s+w/2,s+w]
    kind=="double" && return [s,s+w/3,s+2w/3,s+w]
    [s,s+w]
end

# Golub-Welsch nodes, then independent fixed-order quadrature on each smooth piece.
const EIG = eigen(SymTridiagonal(zeros(64),[j/sqrt(4j^2-1) for j=1:63]))
const NODES = EIG.values
const WEIGHTS = 2 .* EIG.vectors[1,:].^2
function continuous_value(p,t,op="convolution")
    a,b=p.xs,p.xs+p.xw
    hk=knots(p.hkind,p.hw,p.hs)
    cuts=sort(unique(filter(v->a<=v<=b,[a,b,knots(p.xkind,p.xw,p.xs)...,(op=="convolution" ? t .- hk : t .+ hk)...])))
    result=0.
    for j=2:length(cuts)
        mid=(cuts[j-1]+cuts[j])/2; half=(cuts[j]-cuts[j-1])/2
        result += half*sum(WEIGHTS[i]*signal(p,:x,mid+half*NODES[i])*signal(p,:h,op=="convolution" ? t-mid-half*NODES[i] : mid+half*NODES[i]-t) for i=1:64)
    end
    result
end
function plot_range(p,op="convolution")
    a = p.hkind=="gaussian" ? p.hs-4p.hw : p.hs
    b = p.hs+(p.hkind=="gaussian" ? 4p.hw : p.hkind=="decay" ? 6p.hw : p.hw)
    lo,hi = op=="convolution" ? (p.xs+a,p.xs+p.xw+b) : (p.xs-b,p.xs+p.xw-a)
    pad=.08*(hi-lo); (lo-pad,hi+pad)
end
function generate(folder=@__DIR__)
    open(joinpath(folder,"discrete.csv"),"w") do io
        println(io,"example,operation,coordinate,output")
        for id in DISCRETE, op in ["convolution","correlation"], row in discrete_output(discrete_preset(id),op)
            @printf(io,"%s,%s,%d,%.17g\n",id,op,row.t,Float64(row.y))
        end
    end
    open(joinpath(folder,"continuous.csv"),"w") do io
        println(io,"example,operation,coordinate,output")
        for id in CONTINUOUS, op in ["convolution","correlation"]
            p=continuous_preset(id); a,b=plot_range(p,op)
            for t in range(a,b,length=81)
                @printf(io,"%s,%s,%.17g,%.17g\n",id,op,t,continuous_value(p,t,op))
            end
        end
    end
    println("Generated 102 discrete and 972 continuous reference rows.")
end
abspath(PROGRAM_FILE)==(@__FILE__) && generate()
