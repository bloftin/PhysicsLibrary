using LinearAlgebra, Printf
const CASES=["cone","ornament","inverse","lights","power","rounded","cylinder","twisted","reversed","axis","apex","outside"]
B(s)=parse(BigFloat,string(s))
function preset(id)
    H=B(2); R0=B("0.8"); power=B(1); N=B(2); rho=B("0.65"); theta=BigFloat(pi)/6; u=B("0.45"); cylinder=false
    id=="cone" && (N=B(0))
    id=="ornament" && ((N,rho,u)=(B(1)/3,B("0.75"),B("0.25")))
    id=="inverse" && ((N,rho,theta,u)=(B(1)/3,B("0.5"),7BigFloat(pi)/6,B("0.5")))
    id=="lights" && ((H,R0,N,rho,theta,u)=(B("2.4"),B("0.9"),B(3),B(1),B(0),B("0.5")))
    id=="power" && (power=B(2))
    id=="rounded" && (power=B("0.6"))
    id=="cylinder" && ((cylinder,N)=(true,B(0)))
    id=="twisted" && (cylinder=true)
    id=="reversed" && (N=B(-3))
    id=="axis" && (rho=B(0))
    id=="apex" && ((power,u)=(B("0.6"),B(1)))
    id=="outside" && (rho=B("1.25"))
    (;H,R0,power,N,rho,theta,u,cylinder)
end
function evaluate(p,u=p.u)
    R=p.cylinder ? p.R0 : p.R0*(1-u)^p.power
    Rp=p.cylinder ? B(0) : u==1 && p.power<1 ? nothing : -p.power*p.R0/p.H*(1-u)^(p.power-1)
    psi=2BigFloat(pi)*p.N*u; phi=p.theta+psi; r=p.rho*R; x=r*cos(phi); y=r*sin(phi); z=p.H*u
    volume=BigFloat(pi)*p.R0^2*p.H/(p.cylinder ? 1 : 2p.power+1)
    pitch=p.N==0 ? nothing : p.H/abs(p.N)
    if R==0
        return (;R,r,psi,phi,x,y,z,J=B(0),Rp,volume,pitch,basis=nothing,angles=[nothing,nothing,nothing])
    end
    # Different construction from the browser: rotate local derivative columns.
    rotation=BigFloat[cos(phi) -sin(phi) 0; sin(phi) cos(phi) 0; 0 0 1]
    local_derivatives=BigFloat[R 0 p.rho*Rp; 0 r r*2BigFloat(pi)*p.N/p.H; 0 0 1]
    basis=rotation*local_derivatives
    J=det(basis)
    angle(i,j)=norm(basis[:,i])*norm(basis[:,j])==0 ? nothing : acos(clamp(dot(basis[:,i],basis[:,j])/(norm(basis[:,i])*norm(basis[:,j])),-1,1))*180/BigFloat(pi)
    (;R,r,psi,phi,x,y,z,J,Rp,volume,pitch,basis,angles=[angle(1,2),angle(1,3),angle(2,3)])
end
function inverse(p,x,y,z)
    u=z/p.H; R=p.cylinder ? p.R0 : p.R0*(1-u)^p.power; r=hypot(x,y)
    R==0 && return (rho=nothing,theta=nothing)
    r==0 && return (rho=B(0),theta=nothing)
    (rho=r/R,theta=mod(atan(y,x)-2BigFloat(pi)*p.N*u,2BigFloat(pi)))
end
function generate(folder=@__DIR__)
    setprecision(256) do
        open(joinpath(folder,"reference.csv"),"w") do io
            println(io,"example,u,R,r,psi,phi,x,y,z,J,Rp,volume,pitch,a01,a02,a12,b00,b01,b02,b10,b11,b12,b20,b21,b22")
            for id in CASES, i=0:60
                p=preset(id); u=B(i)/60; q=evaluate(p,u)
                values=Any[id,u,q.R,q.r,q.psi,q.phi,q.x,q.y,q.z,q.J,q.Rp,q.volume,q.pitch,q.angles...]
                append!(values,q.basis===nothing ? fill(nothing,9) : [q.basis[i,j] for j=1:3 for i=1:3])
                println(io,join([v===nothing ? "" : v isa String ? v : @sprintf("%.17g",Float64(v)) for v in values],","))
            end
        end
    end
    println("Generated 732 reference points with 256-bit Julia calculations.")
end
abspath(PROGRAM_FILE)==(@__FILE__) && generate()
