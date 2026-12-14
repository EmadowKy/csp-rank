// CSP 44 · 原卷页码与完整样例。limits in milliseconds, memory in MiB.
const tasks=[
{title:'四分位数',id:'quartile',time:1000,mem:512,groups:Array(10).fill([1,10]),
pages:[2,5],
samples:[['9\n0 0.000 0.25 0.3 0.475 0.50 0.9 0.99 0.999','0.125 0.475 0.945\n0.25 0.475 0.9'],['10\n0.1 0.2 0.3 0.4 0.5 0.6 0.7 0.8 0.9 1','0.3 0.55 0.8\n0.325 0.55 0.775'],['4\n0.1 0.5 0.6 0.755','0.3 0.55 0.6775\n0.4 0.55 0.63875']]},
{title:'来电排班',id:'call',time:1000,mem:512,groups:Array(20).fill([1,5]),
pages:[6,7],
samples:[['6 1\n101010','5']]},
{title:'浮点解析',id:'decimal',time:1000,mem:512,groups:Array(20).fill([1,5]),
pages:[8,13],
samples:[['9\n0.0 0x8000\nnan 0x6a6c\n1101.001101100 0x6a6c\n0.00000111111111111 0x0fff\nnan 0xff00\n-infinity 0xff00\n-1.10101 0x235a\n11001.10101 0x4e6a\n-1111111111110000.0 0xfc00','13 2 3 4 5 6 7 8 9 10 11 12 13 14\n1 2\n1 3\n3 2 3 4\n5 2 3 4 5 6\n1 7\n0\n1 5\n1 5']]},
{title:'星际虫洞',id:'planet',time:2000,mem:1024,groups:[[10,30],[10,30],[10,20],[10,20]],
pages:[14,16],
samples:[['7 8\n1 2\n1 3\n2 4\n2 5\n1 6\n1 7\na 5 2 0\nb 4 2 1\nb 2 1 1\nb 3 1 1\nb 4 2 3\na 7 1 5\nb 6 1 5\nb 7 1 7','17\n37\n17\n19\n17\n29\n23\n23']]},
{title:'最小公倍数',id:'lcm',time:3000,mem:512,groups:[[5,5],[5,7],[5,13],[5,20],[5,25],[5,30]],
pages:[17,19],
samples:[['6 4\n4 6 3 5 1 2\n1 3\n2 4\n5 5\n4 6','24\n27\n0\n9']]}
];
