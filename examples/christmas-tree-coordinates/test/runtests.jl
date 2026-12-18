using Test
include("../christmas-tree-coordinates.jl")
setprecision(256) do
 @testset "Mapping, inverse and Jacobian" begin
    for id in CASES, i=0:60
        p=preset(id); u=B(i)/60; q=evaluate(p,u)
        @test q.x^2+q.y^2 ≈ q.r^2 atol=big"1e-65"
        @test q.J ≈ p.rho*q.R^2 atol=big"1e-65"
        if q.R>0 && q.r>0
            inv=inverse(p,q.x,q.y,q.z)
            @test inv.rho ≈ p.rho atol=big"1e-65"
            @test abs(sin(inv.theta-p.theta))<big"1e-65"
        end
    end
 end
 @testset "Article examples and limits" begin
    a=evaluate(preset("ornament")); @test a.x ≈ B("0.225") atol=big"1e-65"; @test a.y ≈ B("0.225")*sqrt(B(3)) atol=big"1e-65"
    p=preset("inverse"); q=inverse(p,B(0),B("-0.2"),B(1));@test q.rho ≈ B("0.5");@test q.theta ≈ 7BigFloat(pi)/6
    p=preset("lights");q=evaluate(p);@test q.pitch ≈ B("0.8");@test q.x ≈ B("-0.45");@test abs(q.y)<big"1e-65"
    q=evaluate(preset("cylinder"));@test all(a≈90 for a in q.angles)
    q=evaluate(preset("twisted"));@test q.angles[2]≈90;@test q.angles[3]<90
    q=evaluate(preset("axis"));@test q.J==0;@test q.angles[1]===nothing
    q=evaluate(preset("apex"));@test q.Rp===nothing;@test q.basis===nothing
    for id in CASES
        p=preset(id); q=evaluate(p);r=evaluate(merge(p,(N=B(-4),)))
        @test q.R==r.R;@test q.volume==r.volume;@test q.J ≈ r.J atol=big"1e-65"
    end
 end
end
