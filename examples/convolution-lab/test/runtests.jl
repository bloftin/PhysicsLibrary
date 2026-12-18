using Test
include("../convolution-lab.jl")
@testset "Exact discrete algebra" begin
    for id in DISCRETE
        p=discrete_preset(id); y=discrete_output(p)
        @test length(y)==length(p.x)+length(p.h)-1
        @test sum(r.y for r in y)==sum(p.x)*sum(p.h)
        @test y==discrete_output((x=p.h,h=p.x,x0=p.h0,h0=p.x0))
        c=discrete_output(p,"correlation")
        s=reverse(discrete_output((x=p.h,h=p.x,x0=p.h0,h0=p.x0),"correlation"))
        @test all(c[i].t == -s[i].t && c[i].y==s[i].y for i in eachindex(c))
    end
    y=discrete_output(discrete_preset("response"))
    @test y[2].y==5//2
    @test y[3].y==9//4
    @test [r.y for r in discrete_output(discrete_preset("edge"))]==[0,0,1,0,0,-1,0]
end
@testset "Continuous independent quadrature" begin
    p=continuous_preset("boxes")
    for t in range(-1,5,length=121)
        @test continuous_value(p,t) ≈ max(0,1-abs(t-2)/2) atol=2e-13
        @test continuous_value(p,t,"correlation") ≈ max(0,1-abs(t)/2) atol=2e-13
    end
    d=continuous_preset("decay")
    for t in range(-1,7,length=101)
        exact=t<=0 ? 0. : t<1 ? -expm1(-t/.7) : exp(-(t-1)/.7)-exp(-t/.7)
        @test continuous_value(d,t) ≈ exact atol=2e-13
    end
    @test abs(continuous_value(continuous_preset("cancel"),1.5))<2e-13
    for id in CONTINUOUS, op in ["convolution","correlation"]
        q=continuous_preset(id); a,b=plot_range(q,op)
        @test all(isfinite(continuous_value(q,t,op)) for t in range(a,b,length=41))
    end
end
